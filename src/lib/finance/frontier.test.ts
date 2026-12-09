import { describe, expect, it } from 'vitest'
import {
  buildFrontierInput,
  DEFAULT_FRONTIER_SAMPLES,
  DEFAULT_FRONTIER_SEED,
  mulberry32,
  sampleDirichlet,
  sampleGamma,
  simulateFrontier,
} from './frontier'
import { annualizedReturn, arithmeticAnnualReturn } from './metrics'
import { covarianceMatrix, mean, sampleVariance } from './stats'
import type { AlignedData, FrontierInput, FrontierResult } from './types'

/**
 * Monta a entrada da fronteira a partir de parâmetros ANUAIS (mais fáceis de conferir à mão):
 * média diária = μ / 252 e covariância diária = ρ σ_i σ_j / 252, como o motor espera.
 */
function inputFromAnnual(mu: number[], vol: number[], corr: number[][], rf: number, extra: Partial<FrontierInput> = {}): FrontierInput {
  const k = mu.length
  return {
    tickers: mu.map((_, i) => `A${i + 1}`),
    meanDaily: mu.map((m) => m / 252),
    covDaily: corr.map((row, i) => row.map((rho, j) => (rho * vol[i] * vol[j]) / 252)),
    riskFreeDaily: rf / 252,
    userWeights: new Array<number>(k).fill(1 / k),
    samples: DEFAULT_FRONTIER_SAMPLES,
    seed: DEFAULT_FRONTIER_SEED,
    ...extra,
  }
}

/** Resolve A x = b (eliminação de Gauss-Jordan com pivoteamento parcial) — só para as fórmulas analíticas. */
function solve(A: number[][], b: number[]): number[] {
  const n = b.length
  const M = A.map((row, i) => [...row, b[i]])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
    const tmp = M[c]
    M[c] = M[p]
    M[p] = tmp
    for (let r = 0; r < n; r++) {
      if (r === c) continue
      const f = M[r][c] / M[c][c]
      for (let j = c; j <= n; j++) M[r][j] -= f * M[c][j]
    }
  }
  return M.map((row, i) => row[n] / row[i])
}

const normalize = (x: number[]) => {
  const s = x.reduce((a, b) => a + b, 0)
  return x.map((v) => v / s)
}

function expectNoNaN(res: FrontierResult): void {
  for (const arr of [res.risk, res.ret, res.sharpe]) {
    for (let i = 0; i < arr.length; i++) expect(Number.isFinite(arr[i])).toBe(true)
  }
  for (const p of [res.maxSharpe, res.minVariance, res.user]) {
    expect(Number.isFinite(p.risk)).toBe(true)
    expect(Number.isFinite(p.ret)).toBe(true)
    expect(p.sharpe === null || Number.isFinite(p.sharpe)).toBe(true)
    expect(p.weights.every(Number.isFinite)).toBe(true)
  }
}

describe('fronteira eficiente — 2 ativos não correlacionados (fórmulas analíticas)', () => {
  // A: μ = 15% a.a., σ = 30% a.a. · B: μ = 8% a.a., σ = 10% a.a. · ρ = 0 · rf = 5% a.a.
  const input = inputFromAnnual([0.15, 0.08], [0.3, 0.1], [[1, 0], [0, 1]], 0.05, { userWeights: [0.5, 0.5] })
  const res = simulateFrontier(input)

  it('mínima variância: w_A = σB² / (σA² + σB²) = 0,01 / 0,10 = 10%', () => {
    // risco mínimo = √(1 / (1/σA² + 1/σB²)) = √(1 / (11,111 + 100)) = √0,0090 = 0,0948683
    expect(res.minVariance.weights[0]).toBeCloseTo(0.1, 2)
    expect(res.minVariance.weights[1]).toBeCloseTo(0.9, 2)
    expect(res.minVariance.risk).toBeCloseTo(0.0948683, 4)
    // nenhuma carteira da nuvem tem risco menor que o mínimo teórico
    for (let i = 0; i < res.risk.length; i++) expect(res.risk[i]).toBeGreaterThanOrEqual(0.0948683 - 1e-7)
  })

  it('máximo Sharpe (carteira tangente): w ∝ Σ⁻¹(μ − rf)', () => {
    // z_A = (0,15 − 0,05) / 0,09 = 1,1111;  z_B = (0,08 − 0,05) / 0,01 = 3
    // w_A = 1,1111 / 4,1111 = 0,27027;  w_B = 0,72973
    // Sharpe máximo = √(Σ (μ_i − rf)² / σ_i²) = √(0,1²/0,09 + 0,03²/0,01) = √0,201111 = 0,448454
    expect(res.maxSharpe.weights[0]).toBeCloseTo(0.27027, 2)
    expect(res.maxSharpe.weights[1]).toBeCloseTo(0.72973, 2)
    expect(res.maxSharpe.sharpe).toBeCloseTo(0.448454, 4)
    for (let i = 0; i < res.sharpe.length; i++) expect(res.sharpe[i]).toBeLessThanOrEqual(0.448454 + 1e-6)
  })

  it('carteira do usuário (50/50) avaliada com os mesmos μ e Σ', () => {
    // ret = 0,5 × 0,15 + 0,5 × 0,08 = 0,115
    // risco = √(0,25 × 0,09 + 0,25 × 0,01) = √0,025 = 0,158114
    // Sharpe = (0,115 − 0,05) / 0,158114 = 0,411096
    expect(res.user.weights).toEqual([0.5, 0.5])
    expect(res.user.ret).toBeCloseTo(0.115, 12)
    expect(res.user.risk).toBeCloseTo(Math.sqrt(0.025), 12)
    expect(res.user.sharpe).toBeCloseTo(0.065 / Math.sqrt(0.025), 10)
  })

  it('cantos (100% em cada ativo), taxa livre de risco e tamanho da nuvem', () => {
    expect(res.assets).toHaveLength(2)
    expect(res.assets[0]).toEqual({ ticker: 'A1', risk: expect.closeTo(0.3, 12), ret: expect.closeTo(0.15, 12) })
    expect(res.assets[1]).toEqual({ ticker: 'A2', risk: expect.closeTo(0.1, 12), ret: expect.closeTo(0.08, 12) })
    expect(res.riskFree).toBeCloseTo(0.05, 12)
    // sem o CDI composto na entrada, a tela não tem o que mostrar ao lado
    expect(res.riskFreeCompound).toBeNull()
    expect(res.samples).toBe(DEFAULT_FRONTIER_SAMPLES)
    expect(res.risk).toBeInstanceOf(Float64Array)
    expect(res.risk).toHaveLength(DEFAULT_FRONTIER_SAMPLES)
    expect(res.ret).toHaveLength(DEFAULT_FRONTIER_SAMPLES)
    expect(res.sharpe).toHaveLength(DEFAULT_FRONTIER_SAMPLES)
    expect(res.tickers).toEqual(['A1', 'A2'])
    // só compra e 100% investida: o retorno de toda carteira fica entre o menor e o maior μ
    for (let i = 0; i < res.ret.length; i++) {
      expect(res.ret[i]).toBeGreaterThanOrEqual(0.08 - 1e-12)
      expect(res.ret[i]).toBeLessThanOrEqual(0.15 + 1e-12)
    }
    expectNoNaN(res)
  })
})

describe('fronteira eficiente — 3 ativos correlacionados (solução analítica interior)', () => {
  const mu = [0.14, 0.12, 0.09]
  const vol = [0.25, 0.2, 0.15]
  const corr = [
    [1, 0.3, 0.1],
    [0.3, 1, 0.2],
    [0.1, 0.2, 1],
  ]
  const rf = 0.05
  const res = simulateFrontier(inputFromAnnual(mu, vol, corr, rf))
  const cov = corr.map((row, i) => row.map((rho, j) => rho * vol[i] * vol[j]))

  it('Monte Carlo chega perto da tangente e da mínima variância analíticas, sem ultrapassá-las', () => {
    // Tangente: w ∝ Σ⁻¹(μ − rf); mínima variância: w ∝ Σ⁻¹·1 (ambas com pesos > 0 aqui)
    const wTan = normalize(solve(cov, mu.map((m) => m - rf)))
    const wMin = normalize(solve(cov, [1, 1, 1]))
    expect(wTan.every((w) => w > 0) && wMin.every((w) => w > 0)).toBe(true)
    const riskOf = (w: number[]) => Math.sqrt(w.reduce((s, wi, i) => s + wi * w.reduce((t, wj, j) => t + cov[i][j] * wj, 0), 0))
    const sTan = (wTan.reduce((s, w, i) => s + w * mu[i], 0) - rf) / riskOf(wTan)
    const rMin = riskOf(wMin)

    expect(res.maxSharpe.sharpe!).toBeLessThanOrEqual(sTan + 1e-9)
    expect(res.maxSharpe.sharpe!).toBeGreaterThan(sTan * 0.997)
    expect(res.minVariance.risk).toBeGreaterThanOrEqual(rMin - 1e-9)
    expect(res.minVariance.risk).toBeLessThan(rMin * 1.003)
    res.maxSharpe.weights.forEach((w, i) => expect(Math.abs(w - wTan[i])).toBeLessThan(0.05))
    res.minVariance.weights.forEach((w, i) => expect(Math.abs(w - wMin[i])).toBeLessThan(0.05))
    expect(res.maxSharpe.weights.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12)
  })
})

describe('fronteira eficiente — casos de borda', () => {
  it('ótimo no canto: as carteiras de 100% num ativo também são candidatas', () => {
    // B rende abaixo do rf (2% < 5%) e é correlacionado com A: o melhor Sharpe só comprado é 100% A.
    // Sharpe(100% A) = (0,20 − 0,05) / 0,20 = 0,75
    const tan = simulateFrontier(inputFromAnnual([0.2, 0.02], [0.2, 0.2], [[1, 0.5], [0.5, 1]], 0.05))
    expect(tan.maxSharpe.weights).toEqual([1, 0])
    expect(tan.maxSharpe.sharpe).toBeCloseTo(0.75, 10)
    // Mínima variância no canto: com ρ σA = 0,5 × 0,30 = 0,15 > σB = 0,10, o ótimo é 100% B (risco 10%)
    const mv = simulateFrontier(inputFromAnnual([0.15, 0.08], [0.3, 0.1], [[1, 0.5], [0.5, 1]], 0.05))
    expect(mv.minVariance.weights).toEqual([0, 1])
    expect(mv.minVariance.risk).toBeCloseTo(0.1, 12)
  })

  it('um único ativo (k = 1): toda carteira é o próprio ativo', () => {
    // μ = 10%, σ = 20%, rf = 5% → Sharpe = 0,05 / 0,20 = 0,25
    const res = simulateFrontier(inputFromAnnual([0.1], [0.2], [[1]], 0.05, { samples: 500 }))
    expectNoNaN(res)
    expect(res.maxSharpe.weights).toEqual([1])
    expect(res.minVariance.weights).toEqual([1])
    expect(res.user.sharpe).toBeCloseTo(0.25, 12)
    for (let i = 0; i < 500; i++) {
      expect(res.risk[i]).toBeCloseTo(0.2, 12)
      expect(res.ret[i]).toBeCloseTo(0.1, 12)
      expect(res.sharpe[i]).toBeCloseTo(0.25, 12)
    }
  })

  it('ativo de variância zero rendendo o rf (como o CDI): sem NaN', () => {
    // A: μ = 12%, σ = 25%; Z: μ = rf = 10%, σ = 0. Qualquer mistura com w_A > 0:
    // excesso = w_A × 0,02, risco = w_A × 0,25 → Sharpe = 0,08 (constante: é a "linha de mercado de capitais")
    const input: FrontierInput = {
      tickers: ['A', 'Z'],
      meanDaily: [0.12 / 252, 0.1 / 252],
      covDaily: [
        [0.0625 / 252, 0],
        [0, 0],
      ],
      riskFreeDaily: 0.1 / 252,
      userWeights: [0.5, 0.5],
      samples: 2000,
      seed: 7,
    }
    const res = simulateFrontier(input)
    expectNoNaN(res)
    expect(res.assets[1].risk).toBe(0)
    expect(res.minVariance.weights).toEqual([0, 1])
    expect(res.minVariance.risk).toBe(0)
    expect(res.minVariance.sharpe).toBeNull() // 0/0: indefinido
    expect(res.maxSharpe.sharpe).toBeCloseTo(0.08, 6)
    // 50/50: risco = 0,5 × 0,25 = 0,125; ret = 0,11; Sharpe = 0,01 / 0,125 = 0,08
    expect(res.user.risk).toBeCloseTo(0.125, 12)
    expect(res.user.ret).toBeCloseTo(0.11, 12)
    expect(res.user.sharpe).toBeCloseTo(0.08, 10)
  })

  it('todos os ativos sem variância: Sharpe indefinido (null) e nuvem sem NaN', () => {
    const res = simulateFrontier({
      tickers: ['CDI'],
      meanDaily: [0.0004],
      covDaily: [[0]],
      riskFreeDaily: 0.0004,
      userWeights: [1],
      samples: 100,
      seed: 1,
    })
    expectNoNaN(res)
    expect(res.maxSharpe.sharpe).toBeNull()
    expect(res.maxSharpe.weights).toEqual([1])
    expect(res.user.sharpe).toBeNull()
    expect(Array.from(res.sharpe).every((s) => s === 0)).toBe(true)
  })

  it('zero amostras: só os cantos e a carteira do usuário', () => {
    const res = simulateFrontier(inputFromAnnual([0.15, 0.08], [0.3, 0.1], [[1, 0], [0, 1]], 0.05, { samples: 0 }))
    expect(res.risk).toHaveLength(0)
    expect(res.assets).toHaveLength(2)
    expect(res.minVariance.weights).toEqual([0, 1])
  })

  it('amostragem mista cobre as bordas do simplex (carteiras concentradas)', () => {
    // Com 4 ativos, Dirichlet(1) quase nunca gera um peso > 99% (P ≈ 4 × 0,01³ por amostra);
    // a parte esparsa (α = 0,25) gera muitas. Medimos pelo retorno: perto do ativo de maior μ.
    const mu = [0.2, 0.1, 0.06, 0.04]
    const res = simulateFrontier(
      inputFromAnnual(mu, [0.3, 0.2, 0.15, 0.1], [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]], 0.05),
    )
    const nearTop = Array.from(res.ret).filter((r) => r >= 0.2 - 0.01 * (0.2 - 0.04)).length
    expect(nearTop).toBeGreaterThan(10)
  })

  it('valida a entrada', () => {
    const ok = inputFromAnnual([0.15, 0.08], [0.3, 0.1], [[1, 0], [0, 1]], 0.05)
    expect(() => simulateFrontier({ ...ok, tickers: [] })).toThrow(/pelo menos um ativo/)
    expect(() => simulateFrontier({ ...ok, meanDaily: [0.001] })).toThrow(/um valor por ativo/)
    expect(() => simulateFrontier({ ...ok, covDaily: [[Number.NaN, 0], [0, 1]] })).toThrow(/covariância/)
    expect(() => simulateFrontier({ ...ok, userWeights: [Number.NaN, 1] })).toThrow(/peso/)
    expect(() => simulateFrontier({ ...ok, samples: -1 })).toThrow(/amostras/)
    expect(() => simulateFrontier({ ...ok, riskFreeCompound: Number.NaN })).toThrow(/CDI composto/)
  })
})

describe('reprodutibilidade e geradores aleatórios', () => {
  const input = inputFromAnnual([0.14, 0.12, 0.09], [0.25, 0.2, 0.15], [[1, 0.3, 0.1], [0.3, 1, 0.2], [0.1, 0.2, 1]], 0.05, { samples: 3000 })

  it('mesma semente → resultado idêntico; outra semente → nuvem diferente', () => {
    const a = simulateFrontier(input)
    const b = simulateFrontier(input)
    expect(b).toEqual(a)
    const c = simulateFrontier({ ...input, seed: 43 })
    expect(Array.from(c.risk)).not.toEqual(Array.from(a.risk))
    // a carteira do usuário não depende da semente
    expect(c.user).toEqual(a.user)
  })

  it('mulberry32: determinístico e uniforme em [0, 1)', () => {
    const r1 = mulberry32(123)
    const r2 = mulberry32(123)
    const xs: number[] = []
    for (let i = 0; i < 100000; i++) {
      const x = r1()
      expect(x).toBe(r2())
      xs.push(x)
    }
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...xs)).toBeLessThan(1)
    // Uniforme(0, 1): média 1/2 e variância 1/12 = 0,083333
    expect(mean(xs)).toBeCloseTo(0.5, 2)
    expect(sampleVariance(xs)).toBeCloseTo(1 / 12, 3)
    expect(mulberry32(124)()).not.toBe(mulberry32(123)())
  })

  it('Gamma(α): média = α e variância = α (Marsaglia–Tsang; α < 1 pelo "boost" U^(1/α))', () => {
    for (const alpha of [0.25, 1, 2.5]) {
      const rng = mulberry32(99)
      const xs = Array.from({ length: 60000 }, () => sampleGamma(alpha, rng))
      expect(xs.every((x) => x >= 0 && Number.isFinite(x))).toBe(true)
      expect(Math.abs(mean(xs) / alpha - 1)).toBeLessThan(0.03)
      expect(Math.abs(sampleVariance(xs) / alpha - 1)).toBeLessThan(0.06)
    }
    expect(() => sampleGamma(0, mulberry32(1))).toThrow()
  })

  it('Dirichlet(α): pesos ≥ 0 que somam 1, média 1/k e variância (1/k)(1 − 1/k)/(kα + 1)', () => {
    // k = 5: α = 1 → 0,16 / 6 = 0,026667;  α = 0,25 → 0,16 / 2,25 = 0,071111 (mais concentrada)
    const k = 5
    for (const alpha of [1, 0.25]) {
      const rng = mulberry32(2024)
      const w = new Float64Array(k)
      const first: number[] = []
      for (let s = 0; s < 40000; s++) {
        sampleDirichlet(alpha, rng, w)
        let sum = 0
        for (let i = 0; i < k; i++) {
          expect(w[i]).toBeGreaterThanOrEqual(0)
          sum += w[i]
        }
        expect(sum).toBeCloseTo(1, 12)
        first.push(w[0])
      }
      const expectedVar = (1 / k) * (1 - 1 / k) / (k * alpha + 1)
      expect(mean(first)).toBeCloseTo(1 / k, 2)
      expect(Math.abs(sampleVariance(first) / expectedVar - 1)).toBeLessThan(0.05)
    }
  })
})

describe('buildFrontierInput', () => {
  const aligned: AlignedData = {
    dates: ['2024-01-02', '2024-01-03', '2024-01-04', '2024-01-05'],
    tickers: ['A', 'CDI'],
    assetReturns: [
      [0.01, -0.02, 0.015],
      [0.0004, 0.0004, 0.0008],
    ],
    benchmarkReturns: [0.005, -0.01, 0.01],
    cdiReturns: [0.0004, 0.0004, 0.0008],
    effectiveStart: '2024-01-02',
    effectiveEnd: '2024-01-05',
    warnings: [],
  }

  it('média e covariância amostral diárias; rf = média do CDI diário; padrões 10 000 / 42', () => {
    const fi = buildFrontierInput(aligned, [0.6, 0.4])
    expect(fi.tickers).toEqual(['A', 'CDI'])
    // média de A = (0,01 − 0,02 + 0,015) / 3 = 0,0016667
    expect(fi.meanDaily[0]).toBeCloseTo(0.005 / 3, 15)
    expect(fi.covDaily).toEqual(covarianceMatrix(aligned.assetReturns))
    // rf diário = (0,0004 + 0,0004 + 0,0008) / 3 = 0,00053333
    expect(fi.riskFreeDaily).toBeCloseTo(0.0016 / 3, 15)
    // o ativo CDI tem exatamente a média do rf → excesso zero no canto do CDI
    expect(fi.meanDaily[1]).toBe(fi.riskFreeDaily)
    expect(fi.userWeights).toEqual([0.6, 0.4])
    expect(fi.samples).toBe(10000)
    expect(fi.seed).toBe(42)
    expect(buildFrontierInput(aligned, [0.6, 0.4], { samples: 50, seed: 3 })).toMatchObject({ samples: 50, seed: 3 })
  })

  it('lança erro se o número de pesos não bater com o de ativos', () => {
    expect(() => buildFrontierInput(aligned, [1])).toThrow(/pesos/)
  })

  it('o CDI da fronteira bate com o da Visão geral nas duas convenções', () => {
    const fi = buildFrontierInput(aligned, [0.6, 0.4], { samples: 20 })
    const res = simulateFrontier(fi)
    // média diária × 252 (a mesma do Sharpe dos cards) e composto (o do card de retorno anualizado)
    expect(res.riskFree).toBeCloseTo(arithmeticAnnualReturn(aligned.cdiReturns), 15)
    expect(res.riskFreeCompound).toBeCloseTo(annualizedReturn(aligned.cdiReturns), 15)
    // CDI positivo: o composto fica acima da média diária × 252
    expect(res.riskFreeCompound!).toBeGreaterThan(res.riskFree)
  })
})
