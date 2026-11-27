import { describe, expect, it } from 'vitest'
import { CDI_ASSET, type Asset, type PricePoint, type RatePoint } from '../../types'
import { runAnalysis } from './analysis'

/** n dias úteis (seg–sex) a partir de uma data. */
function weekdays(start: string, n: number): string[] {
  const out: string[] = []
  const d = new Date(`${start}T12:00:00Z`)
  while (out.length < n) {
    const wd = d.getUTCDay()
    if (wd !== 0 && wd !== 6) out.push(d.toISOString().slice(0, 10))
    d.setUTCDate(d.getUTCDate() + 1)
  }
  return out
}

const dates = weekdays('2024-01-01', 300)
/** Série com tendência e oscilação determinísticas. */
const series = (drift: number, amp: number, phase: number): PricePoint[] =>
  dates.map((date, i) => ({ date, price: 100 * (1 + drift) ** i * (1 + amp * Math.sin(i / 7 + phase)) }))

const benchmark = series(0.0003, 0.05, 0)
const prices = { AAAA3: series(0.0005, 0.08, 1), BBBB11: series(0.0002, 0.03, 2) }
const cdi: RatePoint[] = dates.map((date) => ({ date, rate: 0.0004 }))
const asset = (ticker: string): Asset => ({ ticker, name: ticker, kind: 'acao' })

const base = {
  prices,
  benchmark,
  cdi,
  ipca: [{ month: '2024-01', rate: 0.004 }],
  start: dates[0],
  end: dates[dates.length - 1],
  initialValue: 10_000,
  rebalance: 'mensal' as const,
}

describe('runAnalysis (ponta a ponta)', () => {
  const items = [
    { asset: CDI_ASSET, weight: 0.4 },
    { asset: asset('AAAA3'), weight: 0.35 },
    { asset: asset('BBBB11'), weight: 0.25 },
  ]
  const r = runAnalysis({ ...base, items })

  it('tamanhos consistentes e todas as séries começam no valor inicial', () => {
    const n = r.aligned.dates.length
    expect(n).toBe(300)
    expect(r.simulation.wealth).toHaveLength(n)
    expect(r.series.carteira[0]).toBe(10_000)
    expect(r.series.cdi[0]).toBe(10_000)
    expect(r.series.ibovespa[0]).toBe(10_000)
    expect(r.drawdown.carteira).toHaveLength(n)
  })

  it('o CDI da série bate com a capitalização da taxa diária', () => {
    // 299 intervalos a 0,04% a.d. (sem dias extras de CDI neste calendário sintético)
    expect(r.series.cdi[r.series.cdi.length - 1]).toBeCloseTo(10_000 * 1.0004 ** 299, 6)
  })

  it('métricas finitas, comparação das 4 frequências e matriz de correlação sem o CDI', () => {
    for (const v of [r.metrics.annualizedReturn, r.metrics.annualizedVolatility, r.metrics.beta, r.metrics.sharpe]) {
      expect(Number.isFinite(v)).toBe(true)
    }
    expect(r.rebalanceComparison.map((c) => c.frequency)).toEqual(['nenhum', 'mensal', 'trimestral', 'anual'])
    expect(r.correlation.tickers).toEqual(['AAAA3', 'BBBB11'])
    expect(r.correlation.matrix[0][0]).toBe(1)
    expect(r.frontierInput.tickers).toEqual(['CDI', 'AAAA3', 'BBBB11'])
    expect(r.frontierInput.userWeights.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12)
  })

  it('erros com mensagem em português', () => {
    expect(() => runAnalysis({ ...base, items: [{ asset: asset('AAAA3'), weight: 0.9 }] })).toThrow(/somam/)
    expect(() => runAnalysis({ ...base, items: [{ asset: asset('ZZZZ3'), weight: 1 }] })).toThrow(/Não há dados de preço para ZZZZ3/)
    expect(() => runAnalysis({ ...base, items: [{ asset: asset('AAAA3'), weight: 1 }], end: dates[10] })).toThrow(/mínimo/)
  })
})
