/**
 * Estatística descritiva básica usada pelo motor quantitativo.
 *
 * Convenções:
 * - Variância, desvio-padrão e covariância são AMOSTRAIS (divisor n − 1), como
 *   no Excel (VAR.A / DESVPAD.A / COVARIAÇÃO.S) — é o padrão para estimar a
 *   volatilidade a partir de uma amostra de retornos históricos.
 * - Amostra com menos de 2 observações → NaN (a estatística não é definida).
 * - Correlação com uma série de variância (praticamente) zero → NaN; a interface
 *   exibe "—" (src/lib/format.ts converte NaN em travessão).
 * - Usamos o algoritmo de duas passagens (primeiro a média, depois os desvios),
 *   numericamente mais estável que a fórmula "média dos quadrados − quadrado da média".
 */

/**
 * Desvio-padrão abaixo do qual consideramos a série constante.
 * Escala: retornos diários em decimal (um ativo de bolsa tem ~0,01 a 0,03 ao dia;
 * o CDI real varia ~1e-4). 1e-12 só captura séries de fato constantes, cuja
 * variância "não nula" é apenas ruído de arredondamento de ponto flutuante.
 */
export const ZERO_STD_EPSILON = 1e-12

/** Média aritmética. Vazio → NaN. */
export function mean(xs: readonly number[]): number {
  const n = xs.length
  if (n === 0) return NaN
  let sum = 0
  for (let i = 0; i < n; i++) sum += xs[i]
  return sum / n
}

/** Variância amostral (n − 1). n < 2 → NaN. */
export function sampleVariance(xs: readonly number[]): number {
  const n = xs.length
  if (n < 2) return NaN
  const m = mean(xs)
  let ss = 0
  for (let i = 0; i < n; i++) {
    const d = xs[i] - m
    ss += d * d
  }
  return ss / (n - 1)
}

/** Desvio-padrão amostral (n − 1). n < 2 → NaN. */
export function sampleStd(xs: readonly number[]): number {
  return Math.sqrt(sampleVariance(xs))
}

function assertSameLength(xs: readonly number[], ys: readonly number[]): void {
  if (xs.length !== ys.length) {
    throw new Error(`As séries precisam ter o mesmo tamanho (${xs.length} ≠ ${ys.length}).`)
  }
}

/** Covariância amostral (n − 1). n < 2 → NaN. Lança erro se os tamanhos diferirem. */
export function sampleCovariance(xs: readonly number[], ys: readonly number[]): number {
  assertSameLength(xs, ys)
  const n = xs.length
  if (n < 2) return NaN
  const mx = mean(xs)
  const my = mean(ys)
  let s = 0
  for (let i = 0; i < n; i++) s += (xs[i] - mx) * (ys[i] - my)
  return s / (n - 1)
}

/**
 * Correlação de Pearson = cov(x, y) / (σx · σy), limitada a [−1, 1] para absorver
 * arredondamentos (ex.: 1,0000000000000002).
 * NaN quando n < 2 ou quando alguma das séries tem variância (praticamente) zero.
 */
export function pearsonCorrelation(xs: readonly number[], ys: readonly number[]): number {
  assertSameLength(xs, ys)
  const n = xs.length
  if (n < 2) return NaN
  const mx = mean(xs)
  const my = mean(ys)
  let sxy = 0
  let sxx = 0
  let syy = 0
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx
    const dy = ys[i] - my
    sxy += dx * dy
    sxx += dx * dx
    syy += dy * dy
  }
  // O divisor (n − 1) se cancela na razão; comparamos o desvio-padrão com o limite de "série constante".
  const sx = Math.sqrt(sxx / (n - 1))
  const sy = Math.sqrt(syy / (n - 1))
  if (!(sx > ZERO_STD_EPSILON) || !(sy > ZERO_STD_EPSILON)) return NaN
  const r = sxy / Math.sqrt(sxx * syy)
  return Math.max(-1, Math.min(1, r))
}

function assertRectangular(series: readonly (readonly number[])[]): number {
  if (series.length === 0) return 0
  const n = series[0].length
  for (const s of series) {
    if (s.length !== n) throw new Error('Todas as séries precisam ter o mesmo tamanho.')
  }
  return n
}

/** Desvios em relação à média de cada série (reaproveitados nas matrizes). */
function deviations(series: readonly (readonly number[])[]): Float64Array[] {
  return series.map((s) => {
    const m = mean(s)
    const d = new Float64Array(s.length)
    for (let i = 0; i < s.length; i++) d[i] = s[i] - m
    return d
  })
}

/**
 * Matriz de covariância amostral k × k (series[a] = retornos do ativo a).
 * Simétrica por construção; com n < 2 observações todos os elementos são NaN.
 */
export function covarianceMatrix(series: readonly (readonly number[])[]): number[][] {
  const k = series.length
  const n = assertRectangular(series)
  const out: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(NaN))
  if (n < 2) return out
  const dev = deviations(series)
  for (let a = 0; a < k; a++) {
    for (let b = a; b < k; b++) {
      let s = 0
      const da = dev[a]
      const db = dev[b]
      for (let i = 0; i < n; i++) s += da[i] * db[i]
      const c = s / (n - 1)
      out[a][b] = c
      out[b][a] = c
    }
  }
  return out
}

/**
 * Matriz de correlação de Pearson k × k.
 * Diagonal = 1 sempre (todo ativo é perfeitamente correlacionado consigo mesmo, por definição);
 * fora da diagonal, NaN quando alguma das séries tem variância zero ou n < 2.
 */
export function correlationMatrix(series: readonly (readonly number[])[]): number[][] {
  const k = series.length
  const n = assertRectangular(series)
  const out: number[][] = Array.from({ length: k }, (_, a) =>
    Array.from({ length: k }, (_, b) => (a === b ? 1 : NaN)),
  )
  if (n < 2) return out
  const dev = deviations(series)
  const ss = dev.map((d) => {
    let s = 0
    for (let i = 0; i < n; i++) s += d[i] * d[i]
    return s
  })
  for (let a = 0; a < k; a++) {
    const sa = Math.sqrt(ss[a] / (n - 1))
    for (let b = a + 1; b < k; b++) {
      const sb = Math.sqrt(ss[b] / (n - 1))
      let r = NaN
      if (sa > ZERO_STD_EPSILON && sb > ZERO_STD_EPSILON) {
        let s = 0
        const da = dev[a]
        const db = dev[b]
        for (let i = 0; i < n; i++) s += da[i] * db[i]
        r = Math.max(-1, Math.min(1, s / Math.sqrt(ss[a] * ss[b])))
      }
      out[a][b] = r
      out[b][a] = r
    }
  }
  return out
}
