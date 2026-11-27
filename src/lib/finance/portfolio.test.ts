import { describe, expect, it } from 'vitest'
import type { RebalanceFrequency } from '../../types'
import { isPeriodEnd, normalizeWeights, REBALANCE_FREQUENCIES, simulatePortfolio } from './portfolio'

function run(dates: string[], assetReturns: number[][], rebalance: RebalanceFrequency, weights = [0.5, 0.5]) {
  return simulatePortfolio({ assetReturns, weights, dates, initialValue: 100, rebalance })
}

describe('rebalanceamento — exemplo à mão (virada de mês)', () => {
  // Pregões: 30/01, 31/01, 01/02, 02/02 (3 intervalos)
  // A rende +100% no 1º intervalo; B rende +100% no 3º. Carteira 50/50 de R$ 100.
  const dates = ['2024-01-30', '2024-01-31', '2024-02-01', '2024-02-02']
  const A = [1.0, 0, 0]
  const B = [0, 0, 1.0]

  it('sem rebalancear (buy-and-hold) termina em R$ 200', () => {
    // 30/01: A = 50, B = 50
    // 31/01: A = 100, B = 50 → 150 (pesos derivam para 2/3 e 1/3)
    // 01/02: 150 (nada muda)
    // 02/02: B = 100 → A + B = 200
    const sim = run(dates, [A, B], 'nenhum')
    expect(sim.wealth[0]).toBe(100)
    expect(sim.wealth[1]).toBeCloseTo(150, 10)
    expect(sim.wealth[2]).toBeCloseTo(150, 10)
    expect(sim.wealth[3]).toBeCloseTo(200, 10)
    // retorno da carteira = Σ peso vigente × retorno do ativo
    // intervalo 0: 0,5 × 1 + 0,5 × 0 = 0,5; intervalo 2: (1/3) × 1 = 0,3333
    expect(sim.returns[0]).toBeCloseTo(0.5, 12)
    expect(sim.returns[1]).toBeCloseTo(0, 12)
    expect(sim.returns[2]).toBeCloseTo(1 / 3, 12)
    expect(sim.rebalanceDates).toEqual([])
    // ao final: A = 100, B = 100 → 50% / 50%
    expect(sim.finalWeights[0]).toBeCloseTo(0.5, 12)
    expect(sim.finalWeights[1]).toBeCloseTo(0.5, 12)
  })

  it('rebalanceamento mensal no fechamento de 31/01 termina em R$ 225', () => {
    // 31/01 é o último pregão de janeiro (o seguinte, 01/02, é de fevereiro):
    // no fechamento, 150 volta a 50/50 → A = 75, B = 75
    // 02/02: B dobra → 75 + 150 = 225
    const sim = run(dates, [A, B], 'mensal')
    expect(sim.rebalanceDates).toEqual(['2024-01-31'])
    expect(sim.wealth[1]).toBeCloseTo(150, 10)
    expect(sim.wealth[3]).toBeCloseTo(225, 10)
    expect(sim.returns[2]).toBeCloseTo(0.5, 12)
    // ao final: A = 75, B = 150 → 1/3 e 2/3
    expect(sim.finalWeights[0]).toBeCloseTo(1 / 3, 12)
    expect(sim.finalWeights[1]).toBeCloseTo(2 / 3, 12)
  })

  it('trimestral e anual não rebalanceiam dentro do mesmo trimestre/ano', () => {
    expect(run(dates, [A, B], 'trimestral').wealth[3]).toBeCloseTo(200, 10)
    expect(run(dates, [A, B], 'anual').wealth[3]).toBeCloseTo(200, 10)
  })
})

describe('rebalanceamento — fronteiras de trimestre e de ano', () => {
  it('trimestral só no último pregão de março; mensal também no fim de fevereiro', () => {
    // 29/03/2024 foi Sexta-feira Santa (sem pregão): o último pregão do 1º tri é 28/03
    const dates = ['2024-02-28', '2024-02-29', '2024-03-01', '2024-03-28', '2024-04-01', '2024-04-02']
    const A = [1.0, -0.25, 0, 0, 0]
    const B = [0, 0, 0, 0, 1.0]
    // Buy-and-hold: A 50→100 (150) → A 75 (125) → B 50→100 = 175
    const bh = run(dates, [A, B], 'nenhum')
    expect(bh.wealth[5]).toBeCloseTo(175, 10)
    // Trimestral: em 28/03 (125) volta a 62,5 / 62,5 → B dobra → 62,5 + 125 = 187,5
    const q = run(dates, [A, B], 'trimestral')
    expect(q.rebalanceDates).toEqual(['2024-03-28'])
    expect(q.wealth[5]).toBeCloseTo(187.5, 10)
    // Mensal: 29/02 (150) → 75/75; A −25% → 56,25 + 75 = 131,25;
    //         28/03 → 65,625/65,625; B dobra → 65,625 + 131,25 = 196,875
    const m = run(dates, [A, B], 'mensal')
    expect(m.rebalanceDates).toEqual(['2024-02-29', '2024-03-28'])
    expect(m.wealth[5]).toBeCloseTo(196.875, 10)
    // Anual: nenhuma virada de ano → igual ao buy-and-hold
    const y = run(dates, [A, B], 'anual')
    expect(y.rebalanceDates).toEqual([])
    expect(y.wealth[5]).toBeCloseTo(175, 10)
  })

  it('anual (e também mensal/trimestral) no último pregão do ano', () => {
    // 31/12/2024 não teve pregão: o último do ano é 30/12
    const dates = ['2024-12-27', '2024-12-30', '2025-01-02', '2025-01-03']
    const A = [1.0, 0, 0]
    const B = [0, 0, 1.0]
    for (const f of ['anual', 'trimestral', 'mensal'] as const) {
      const sim = run(dates, [A, B], f)
      expect(sim.rebalanceDates).toEqual(['2024-12-30'])
      expect(sim.wealth[3]).toBeCloseTo(225, 10)
    }
    expect(run(dates, [A, B], 'nenhum').wealth[3]).toBeCloseTo(200, 10)
  })

  it('não rebalanceia na primeira data (mesmo sendo fim de mês) nem na última', () => {
    expect(run(['2024-01-31', '2024-02-01', '2024-02-02'], [[0.1, 0.1], [0, 0]], 'mensal').rebalanceDates).toEqual([])
    expect(run(['2024-01-30', '2024-01-31'], [[0.1], [0]], 'mensal').rebalanceDates).toEqual([])
  })
})

describe('simulatePortfolio — propriedades e validação', () => {
  it('um único ativo com peso 1 reproduz exatamente seus retornos', () => {
    const r = [0.01, -0.02, 0.005]
    const sim = simulatePortfolio({
      assetReturns: [r],
      weights: [1],
      dates: ['2024-01-02', '2024-01-03', '2024-01-04', '2024-01-05'],
      initialValue: 1000,
      rebalance: 'mensal',
    })
    expect(sim.returns).toEqual(r)
    expect(sim.wealth[3]).toBeCloseTo(1000 * 1.01 * 0.98 * 1.005, 9)
    expect(sim.finalWeights).toEqual([1])
  })

  it('patrimônio = valor inicial × Π(1 + retorno da carteira)', () => {
    const dates = ['2024-01-30', '2024-01-31', '2024-02-01', '2024-02-02']
    const sim = run(dates, [[0.03, -0.01, 0.02], [-0.01, 0.004, 0.0]], 'mensal')
    let w = 100
    for (let i = 0; i < 3; i++) {
      w *= 1 + sim.returns[i]
      expect(sim.wealth[i + 1]).toBeCloseTo(w, 10)
    }
  })

  it('valida pesos, tamanhos e valor inicial', () => {
    const dates = ['2024-01-02', '2024-01-03']
    expect(() => run(dates, [[0.01], [0.02]], 'nenhum', [0.5, 0.4])).toThrow(/100%/)
    expect(() => run(dates, [[0.01], [0.02]], 'nenhum', [1.5, -0.5])).toThrow(/negativos/)
    expect(() => run(dates, [[0.01], [0.02]], 'nenhum', [1])).toThrow()
    expect(() => run(dates, [[0.01, 0.02], [0.02]], 'nenhum')).toThrow()
    expect(() =>
      simulatePortfolio({ assetReturns: [[0.01]], weights: [1], dates, initialValue: 0, rebalance: 'nenhum' }),
    ).toThrow()
  })

  it('normaliza pesos dentro da tolerância e lista as frequências', () => {
    const w = normalizeWeights([0.3333333, 0.3333333, 0.3333334])
    expect(w.reduce((s, x) => s + x, 0)).toBeCloseTo(1, 15)
    expect(REBALANCE_FREQUENCIES).toEqual(['nenhum', 'mensal', 'trimestral', 'anual'])
  })

  it('isPeriodEnd', () => {
    expect(isPeriodEnd('2024-01-31', '2024-02-01', 'mensal')).toBe(true)
    expect(isPeriodEnd('2024-01-31', '2024-02-01', 'trimestral')).toBe(false)
    expect(isPeriodEnd('2024-06-28', '2024-07-01', 'trimestral')).toBe(true)
    expect(isPeriodEnd('2024-06-28', '2024-07-01', 'anual')).toBe(false)
    expect(isPeriodEnd('2024-12-30', '2025-01-02', 'anual')).toBe(true)
    expect(isPeriodEnd('2024-12-30', '2025-01-02', 'nenhum')).toBe(false)
  })
})
