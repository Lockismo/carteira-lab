/**
 * Fronteira eficiente por simulação de Monte Carlo (modelo de Markowitz).
 *
 * Entradas anualizadas:
 *   μ_ann = 252 × média(retornos diários)   ← média ARITMÉTICA
 *   Σ_ann = 252 × covariância amostral diária
 * Atenção: μ_ann é o retorno médio histórico (o "retorno esperado" de Markowitz,
 * aritmético) e por isso difere do retorno anualizado GEOMÉTRICO (composto) dos cards:
 * em ativos voláteis costuma ser maior (≈ σ²/2, o "arrasto da volatilidade"); no CDI,
 * um pouco menor (não compõe os juros). Os dois estão corretos; só respondem a
 * perguntas diferentes, e a interface rotula cada um. A fronteira PRECISA da média
 * aritmética: só ela é linear nos pesos (ret = w·μ).
 *
 * Para cada carteira w (só compra, 100% investida, sem alavancagem):
 *   ret = w·μ_ann   risco = √(wᵀ Σ_ann w)   Sharpe = (ret − rf) / risco,  rf = 252 × CDI médio diário
 *
 * Amostragem MISTA no simplex (pesos ≥ 0 que somam 1), para cobrir bem tanto o
 * "miolo" quanto as bordas (carteiras concentradas, onde costumam estar a de
 * mínima variância e a de máximo Sharpe):
 *   - ~60%: Dirichlet(α = 1) → uniforme no simplex (exponenciais normalizadas, −ln U);
 *   - ~40%: Dirichlet(α = 0,25) "esparsa" → poucos ativos dominam cada carteira;
 *   - além disso, avaliamos as k carteiras de canto (100% em cada ativo).
 * A carteira de máximo Sharpe e a de mínima variância são escolhidas entre TODAS
 * as avaliadas (simuladas + cantos). Gerador pseudoaleatório com semente
 * (mulberry32): mesma semente → resultado idêntico.
 */
import { annualizedReturn } from './metrics'
import { covarianceMatrix, mean } from './stats'
import type { AlignedData, FrontierInput, FrontierPortfolio, FrontierResult } from './types'
import { TRADING_DAYS_PER_YEAR } from './types'

export const DEFAULT_FRONTIER_SAMPLES = 10000
export const DEFAULT_FRONTIER_SEED = 42
/** Fração das amostras com Dirichlet(1) (uniforme no simplex); o restante é esparso. */
export const UNIFORM_SAMPLE_SHARE = 0.6
/** α da Dirichlet esparsa (α < 1 concentra o peso em poucos ativos). */
export const SPARSE_DIRICHLET_ALPHA = 0.25
/**
 * Risco anualizado mínimo para o Sharpe ser calculado. Abaixo disso o Sharpe é
 * indefinido (null): (ret − rf) vira ruído de arredondamento (~1e-17) e dividir por
 * um risco ~0 produziria números absurdos. 1e-8 a.a. é 0,000001% — muito abaixo de
 * qualquer ativo real (o próprio CDI tem ~0,1% a.a. de "volatilidade").
 */
export const MIN_RISK_FOR_SHARPE = 1e-8

/** Gerador pseudoaleatório mulberry32 (32 bits, rápido e reprodutível). Retorna números em [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed | 0
  return () => {
    // "| 0" mantém o estado em 32 bits (sem perder precisão após milhões de chamadas)
    a = (a + 0x6d2b79f5) | 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Normal padrão por Box–Muller (usa 1 − U ∈ (0, 1] para evitar ln 0). */
function sampleNormal(rng: () => number): number {
  const u1 = 1 - rng()
  const u2 = rng()
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)
}

/**
 * Amostra Gamma(α, 1).
 * - α ≥ 1: método de Marsaglia–Tsang (2000).
 * - α < 1: Gamma(α + 1) · U^(1/α) (truque de "boost" do mesmo artigo).
 */
export function sampleGamma(alpha: number, rng: () => number): number {
  if (!(alpha > 0)) throw new Error('Gamma: α precisa ser maior que zero.')
  if (alpha < 1) {
    const u = rng() // pode ser 0 → resultado 0 (aceitável: peso nulo)
    return sampleGamma(alpha + 1, rng) * Math.pow(u, 1 / alpha)
  }
  const d = alpha - 1 / 3
  const c = 1 / Math.sqrt(9 * d)
  for (;;) {
    let x: number
    let v: number
    do {
      x = sampleNormal(rng)
      v = 1 + c * x
    } while (v <= 0)
    v = v * v * v
    const u = 1 - rng() // (0, 1]
    if (u < 1 - 0.0331 * x * x * x * x) return d * v
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v
  }
}

/**
 * Preenche `out` com uma amostra Dirichlet(α, …, α) (pesos ≥ 0 que somam 1).
 * α = 1 usa exponenciais (−ln U), que é Gamma(1) de forma exata e mais barata.
 */
export function sampleDirichlet(alpha: number, rng: () => number, out: Float64Array): void {
  const k = out.length
  for (let attempt = 0; attempt < 16; attempt++) {
    let sum = 0
    for (let i = 0; i < k; i++) {
      const g = alpha === 1 ? -Math.log(1 - rng()) : sampleGamma(alpha, rng)
      out[i] = g
      sum += g
    }
    if (sum > 0 && Number.isFinite(sum)) {
      for (let i = 0; i < k; i++) out[i] /= sum
      return
    }
  }
  // Praticamente impossível (todas as gammas = 0): pesos iguais
  out.fill(1 / k)
}

interface Evaluated {
  ret: number
  risk: number
  sharpe: number | null
}

/** Avalia uma carteira com μ/Σ já anualizados (cov em vetor linear k × k). */
function evaluate(w: ArrayLike<number>, mu: Float64Array, cov: Float64Array, rf: number): Evaluated {
  const k = mu.length
  let ret = 0
  let variance = 0
  for (let i = 0; i < k; i++) {
    const wi = w[i]
    if (wi === 0) continue
    ret += wi * mu[i]
    // wᵀΣw = Σ_i w_i (Σ_ii w_i + 2 Σ_{j>i} Σ_ij w_j)
    let acc = cov[i * k + i] * wi
    for (let j = i + 1; j < k; j++) acc += 2 * cov[i * k + j] * w[j]
    variance += wi * acc
  }
  // Σ é semidefinida positiva; um valor levemente negativo é só arredondamento
  const risk = Math.sqrt(Math.max(variance, 0))
  const sharpe = risk > MIN_RISK_FOR_SHARPE ? (ret - rf) / risk : null
  return { ret, risk, sharpe }
}

function validateInput(input: FrontierInput): number {
  const k = input.tickers.length
  if (k === 0) throw new Error('Fronteira eficiente: é preciso pelo menos um ativo.')
  if (input.meanDaily.length !== k || input.covDaily.length !== k || input.userWeights.length !== k) {
    throw new Error('Fronteira eficiente: médias, covariâncias e pesos precisam ter um valor por ativo.')
  }
  for (let i = 0; i < k; i++) {
    if (!Number.isFinite(input.meanDaily[i])) throw new Error(`Fronteira eficiente: retorno médio inválido para ${input.tickers[i]}.`)
    if (input.covDaily[i].length !== k) throw new Error('Fronteira eficiente: a matriz de covariância precisa ser quadrada.')
    for (let j = 0; j < k; j++) {
      if (!Number.isFinite(input.covDaily[i][j])) {
        throw new Error('Fronteira eficiente: a matriz de covariância tem valores inválidos (histórico curto demais?).')
      }
    }
    if (!Number.isFinite(input.userWeights[i])) throw new Error('Fronteira eficiente: há um peso inválido na carteira.')
  }
  if (!Number.isFinite(input.riskFreeDaily)) throw new Error('Fronteira eficiente: taxa livre de risco inválida.')
  if (input.riskFreeCompound !== undefined && !Number.isFinite(input.riskFreeCompound)) {
    throw new Error('Fronteira eficiente: CDI composto inválido.')
  }
  if (!Number.isFinite(input.samples) || input.samples < 0) throw new Error('Fronteira eficiente: quantidade de amostras inválida.')
  if (!Number.isFinite(input.seed)) throw new Error('Fronteira eficiente: semente inválida.')
  return k
}

function toPortfolio(weights: ArrayLike<number>, e: Evaluated): FrontierPortfolio {
  return { weights: Array.from(weights), risk: e.risk, ret: e.ret, sharpe: e.sharpe }
}

export function simulateFrontier(input: FrontierInput): FrontierResult {
  const k = validateInput(input)
  const samples = Math.floor(input.samples)
  const P = TRADING_DAYS_PER_YEAR

  // Anualização: μ × 252 (aritmética) e Σ × 252
  const mu = new Float64Array(k)
  const cov = new Float64Array(k * k)
  for (let i = 0; i < k; i++) {
    mu[i] = input.meanDaily[i] * P
    for (let j = 0; j < k; j++) {
      // simetrizamos para blindar contra matrizes levemente assimétricas
      cov[i * k + j] = ((input.covDaily[i][j] + input.covDaily[j][i]) / 2) * P
    }
  }
  const rf = input.riskFreeDaily * P

  const risk = new Float64Array(samples)
  const ret = new Float64Array(samples)
  const sharpe = new Float64Array(samples)

  // Melhores candidatas (em empate, vale a primeira encontrada: cantos, depois amostras em ordem).
  // maxRet é a reserva para o caso degenerado em que nenhum Sharpe é definido (todos os riscos ~0).
  const best: { sharpe: Evaluated | null; maxRet: Evaluated | null; minVar: Evaluated | null } = {
    sharpe: null,
    maxRet: null,
    minVar: null,
  }
  const bestSharpeW = new Float64Array(k)
  const bestRetW = new Float64Array(k)
  const minVarW = new Float64Array(k)

  const consider = (w: Float64Array, e: Evaluated) => {
    if (e.sharpe !== null && (best.sharpe === null || e.sharpe > (best.sharpe.sharpe as number))) {
      best.sharpe = e
      bestSharpeW.set(w)
    }
    if (best.maxRet === null || e.ret > best.maxRet.ret) {
      best.maxRet = e
      bestRetW.set(w)
    }
    if (best.minVar === null || e.risk < best.minVar.risk) {
      best.minVar = e
      minVarW.set(w)
    }
  }

  // 1) Cantos: 100% em cada ativo
  const corner = new Float64Array(k)
  const assets: FrontierResult['assets'] = []
  for (let i = 0; i < k; i++) {
    corner.fill(0)
    corner[i] = 1
    const e = evaluate(corner, mu, cov, rf)
    assets.push({ ticker: input.tickers[i], risk: e.risk, ret: e.ret })
    consider(corner, e)
  }

  // 2) Nuvem de Monte Carlo (mistura uniforme + esparsa)
  const rng = mulberry32(input.seed)
  const nUniform = Math.round(samples * UNIFORM_SAMPLE_SHARE)
  const w = new Float64Array(k)
  for (let s = 0; s < samples; s++) {
    if (k === 1) w[0] = 1
    else sampleDirichlet(s < nUniform ? 1 : SPARSE_DIRICHLET_ALPHA, rng, w)
    const e = evaluate(w, mu, cov, rf)
    risk[s] = e.risk
    ret[s] = e.ret
    // Float64Array não guarda null: Sharpe indefinido (risco ~0) vira 0 na nuvem
    sharpe[s] = e.sharpe ?? 0
    consider(w, e)
  }

  // k ≥ 1 garante ao menos um canto avaliado
  if (best.maxRet === null || best.minVar === null) throw new Error('Fronteira eficiente: nenhuma carteira avaliada.')

  const maxSharpe = best.sharpe !== null ? toPortfolio(bestSharpeW, best.sharpe) : toPortfolio(bestRetW, best.maxRet)
  const user = toPortfolio(input.userWeights, evaluate(input.userWeights, mu, cov, rf))

  return {
    tickers: input.tickers.slice(),
    risk,
    ret,
    sharpe,
    maxSharpe,
    minVariance: toPortfolio(minVarW, best.minVar),
    user,
    assets,
    riskFree: rf,
    riskFreeCompound: input.riskFreeCompound ?? null,
    samples,
  }
}

/**
 * Monta a entrada da fronteira a partir das séries alinhadas:
 * média e covariância AMOSTRAL dos retornos diários de cada ativo; taxa livre de
 * risco = média do retorno diário do CDI na mesma janela (e, só para exibição, o CDI
 * anualizado composto, como nos cards).
 */
export function buildFrontierInput(
  aligned: AlignedData,
  userWeights: number[],
  opts?: { samples?: number; seed?: number },
): FrontierInput {
  if (userWeights.length !== aligned.tickers.length) {
    throw new Error(`Fronteira eficiente: ${userWeights.length} pesos para ${aligned.tickers.length} ativos.`)
  }
  return {
    tickers: aligned.tickers.slice(),
    meanDaily: aligned.assetReturns.map((r) => mean(r)),
    covDaily: covarianceMatrix(aligned.assetReturns),
    riskFreeDaily: mean(aligned.cdiReturns),
    riskFreeCompound: annualizedReturn(aligned.cdiReturns),
    userWeights: userWeights.slice(),
    samples: opts?.samples ?? DEFAULT_FRONTIER_SAMPLES,
    seed: opts?.seed ?? DEFAULT_FRONTIER_SEED,
  }
}
