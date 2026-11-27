import { describe, expect, it } from 'vitest'
import {
  correlationMatrix,
  covarianceMatrix,
  mean,
  pearsonCorrelation,
  sampleCovariance,
  sampleStd,
  sampleVariance,
} from './stats'

describe('média, variância e desvio-padrão amostrais', () => {
  it('confere com o cálculo à mão para [0,10; −0,05; 0,02]', () => {
    // média = (0,10 − 0,05 + 0,02) / 3 = 0,07 / 3 = 0,0233333…
    // desvios: 0,0766667; −0,0733333; −0,0033333
    // quadrados: 0,00587778 + 0,00537778 + 0,00001111 = 0,01126667
    // variância amostral = 0,01126667 / (3 − 1) = 0,00563333
    // desvio-padrão = √0,00563333 = 0,07505553
    const r = [0.1, -0.05, 0.02]
    expect(mean(r)).toBeCloseTo(0.07 / 3, 12)
    expect(sampleVariance(r)).toBeCloseTo(0.00563333333, 10)
    expect(sampleStd(r)).toBeCloseTo(0.07505553499, 10)
  })

  it('devolve NaN quando não há observações suficientes', () => {
    expect(mean([])).toBeNaN()
    expect(sampleVariance([0.01])).toBeNaN()
    expect(sampleStd([])).toBeNaN()
    expect(sampleCovariance([1], [2])).toBeNaN()
    expect(pearsonCorrelation([1], [2])).toBeNaN()
  })

  it('variância de série constante é zero', () => {
    expect(sampleVariance([0.0005, 0.0005, 0.0005, 0.0005])).toBeCloseTo(0, 20)
  })
})

describe('covariância e correlação', () => {
  // b = [0,01; −0,02; 0,03; 0,00]  →  média 0,005; desvios 0,005; −0,025; 0,025; −0,005
  // r = [0,02; −0,03; 0,05; 0,01]  →  média 0,0125; desvios 0,0075; −0,0425; 0,0375; −0,0025
  // Σ desvio_b × desvio_r = 0,0000375 + 0,0010625 + 0,0009375 + 0,0000125 = 0,00205
  // cov amostral = 0,00205 / 3 = 0,00068333
  // Σ desvio_b² = 0,000025 + 0,000625 + 0,000625 + 0,000025 = 0,0013
  // Σ desvio_r² = 0,00005625 + 0,00180625 + 0,00140625 + 0,00000625 = 0,003275
  // correlação = 0,00205 / √(0,0013 × 0,003275) = 0,00205 / 0,00206337 = 0,99352
  const b = [0.01, -0.02, 0.03, 0.0]
  const r = [0.02, -0.03, 0.05, 0.01]

  it('covariância amostral à mão', () => {
    expect(sampleCovariance(r, b)).toBeCloseTo(0.00205 / 3, 12)
    expect(sampleCovariance(b, b)).toBeCloseTo(sampleVariance(b), 15)
  })

  it('correlação à mão', () => {
    expect(pearsonCorrelation(r, b)).toBeCloseTo(0.9935198139, 9)
  })

  it('correlação +1 e −1 para relações lineares exatas', () => {
    const x = [0.01, -0.02, 0.015, 0.003, -0.007]
    expect(pearsonCorrelation(x, x.map((v) => 3 * v + 0.01))).toBeCloseTo(1, 12)
    expect(pearsonCorrelation(x, x.map((v) => -2 * v))).toBeCloseTo(-1, 12)
  })

  it('correlação com série constante é NaN (a interface mostra "—")', () => {
    expect(pearsonCorrelation([0.01, 0.02, -0.01], [0.0004, 0.0004, 0.0004])).toBeNaN()
  })

  it('lança erro com séries de tamanhos diferentes', () => {
    expect(() => sampleCovariance([1, 2], [1, 2, 3])).toThrow()
    expect(() => pearsonCorrelation([1, 2], [1])).toThrow()
  })
})

describe('matrizes', () => {
  const series = [
    [0.01, -0.02, 0.03, 0.0],
    [0.02, -0.03, 0.05, 0.01],
    [0.0004, 0.0004, 0.0004, 0.0004],
  ]

  it('matriz de covariância é simétrica e a diagonal é a variância', () => {
    const m = covarianceMatrix(series)
    expect(m).toHaveLength(3)
    expect(m[0][0]).toBeCloseTo(sampleVariance(series[0]), 15)
    expect(m[1][1]).toBeCloseTo(sampleVariance(series[1]), 15)
    expect(m[0][1]).toBeCloseTo(0.00205 / 3, 12)
    expect(m[1][0]).toBe(m[0][1])
    expect(m[2][2]).toBeCloseTo(0, 20)
  })

  it('matriz de correlação: diagonal 1 (inclusive série constante) e NaN só fora da diagonal', () => {
    const c = correlationMatrix(series)
    expect(c[0][0]).toBe(1)
    expect(c[2][2]).toBe(1)
    expect(c[0][1]).toBeCloseTo(0.9935198139, 9)
    expect(c[1][0]).toBe(c[0][1])
    expect(c[0][2]).toBeNaN()
    expect(c[2][1]).toBeNaN()
  })

  it('matrizes vazias e com n < 2', () => {
    expect(covarianceMatrix([])).toEqual([])
    expect(correlationMatrix([[0.1], [0.2]])).toEqual([
      [1, NaN],
      [NaN, 1],
    ])
    expect(covarianceMatrix([[0.1]])[0][0]).toBeNaN()
    expect(() => covarianceMatrix([[1, 2], [1]])).toThrow()
  })
})
