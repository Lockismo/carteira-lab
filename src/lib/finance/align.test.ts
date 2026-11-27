import { describe, expect, it } from 'vitest'
import type { ISODate, PricePoint, RatePoint } from '../../types'
import { BENCHMARK_TICKER, CDI_TICKER } from '../../types'
import { formatDate } from '../format'
import { alignSeries, MAX_TRAILING_FILL_DAYS, resolvePeriod } from './align'
import { addDays, toDayNumber } from './dates'
import { cumulativeReturn } from './metrics'

/** Dias de semana (seg–sex) de start a end, inclusive — calendário sintético de pregões. */
function weekdays(start: ISODate, end: ISODate): ISODate[] {
  const out: ISODate[] = []
  for (let d = start; d <= end; d = addDays(d, 1)) {
    // 01/01/1970 foi uma quinta-feira (4); 0 = domingo, 6 = sábado
    const dow = (toDayNumber(d) + 4) % 7
    if (dow !== 0 && dow !== 6) out.push(d)
  }
  return out
}

const pricesOn = (dates: readonly ISODate[], f: (i: number) => number): PricePoint[] => dates.map((date, i) => ({ date, price: f(i) }))
const ratesOn = (dates: readonly ISODate[], f: (i: number) => number = () => 0.0004): RatePoint[] =>
  dates.map((date, i) => ({ date, rate: f(i) }))
/** Preço com variação diferente a cada dia (para nenhum retorno ser trivialmente zero). */
const wiggle = (i: number) => 100 * (1 + 0.01 * i + 0.003 * ((i * 7) % 5))

describe('CDI: composição dos dias sem pregão (regra dates[i] ≤ d < dates[i+1])', () => {
  it('Natal de 2025: 24/12 rende CDI mas não tem pregão', () => {
    // Pregões: 23/12 (ter), 26/12 (sex), 29/12 (seg). 24/12 a B3 fecha; 25/12 é feriado para todos.
    // CDI publicado: 23/12, 24/12, 26/12, 29/12 (taxas distintas para sabermos qual entrou em cada intervalo).
    // Intervalo 0 (23/12 → 26/12): datas de CDI 23/12 e 24/12 → (1 + r23)(1 + r24) − 1 (DOIS dias)
    // Intervalo 1 (26/12 → 29/12): só 26/12 (27 e 28 são fim de semana) → r26
    // A taxa de 29/12 rende de 29/12 a 30/12, fora da janela.
    const b3 = ['2025-12-23', '2025-12-26', '2025-12-29']
    const r23 = 0.00050788
    const r24 = 0.0005079
    const r26 = 0.00050792
    const r29 = 0.00050794
    const cdi: RatePoint[] = [
      { date: '2025-12-23', rate: r23 },
      { date: '2025-12-24', rate: r24 },
      { date: '2025-12-26', rate: r26 },
      { date: '2025-12-29', rate: r29 },
    ]
    const a = alignSeries({
      tickers: ['PETR4', CDI_TICKER],
      prices: { PETR4: pricesOn(b3, (i) => [30, 30.6, 30.3][i]) },
      benchmark: pricesOn(b3, (i) => [100, 101, 99][i]),
      cdi,
      start: '2025-12-23',
      end: '2025-12-29',
    })
    expect(a.dates).toEqual(b3)
    expect(a.cdiReturns).toHaveLength(2)
    expect(a.cdiReturns[0]).toBeCloseTo((1 + r23) * (1 + r24) - 1, 15)
    expect(a.cdiReturns[1]).toBeCloseTo(r26, 15)
    // O ativo sintético CDI rende exatamente o CDI de cada intervalo
    expect(a.assetReturns[1]).toEqual(a.cdiReturns)
    // PETR4: 30,6/30 − 1 = 2%; 30,3/30,6 − 1 = −0,98%
    expect(a.assetReturns[0][0]).toBeCloseTo(0.02, 12)
    expect(a.assetReturns[0][1]).toBeCloseTo(30.3 / 30.6 - 1, 12)
    // Ibovespa: 101/100 − 1 = 1%; 99/101 − 1
    expect(a.benchmarkReturns[0]).toBeCloseTo(0.01, 12)
    expect(a.benchmarkReturns[1]).toBeCloseTo(99 / 101 - 1, 12)
    expect(a.warnings).toEqual([])
    expect(a.effectiveStart).toBe('2025-12-23')
    expect(a.effectiveEnd).toBe('2025-12-29')
  })

  it('virada do ano: 31/12 rende CDI mas não tem pregão', () => {
    // Pregões 29/12, 30/12/2025 e 02/01/2026; CDI em 29/12, 30/12, 31/12 e 02/01 (01/01 é feriado)
    // Intervalo 1 (30/12 → 02/01) compõe 30/12 e 31/12: (1 + 0,0005)(1 + 0,0006) − 1 = 0,0011003
    const b3 = ['2025-12-29', '2025-12-30', '2026-01-02']
    const a = alignSeries({
      tickers: [CDI_TICKER],
      prices: {},
      benchmark: pricesOn(b3, (i) => 100 + i),
      cdi: [
        { date: '2025-12-29', rate: 0.0004 },
        { date: '2025-12-30', rate: 0.0005 },
        { date: '2025-12-31', rate: 0.0006 },
        { date: '2026-01-02', rate: 0.0007 },
      ],
      start: '2025-12-29',
      end: '2026-01-02',
    })
    expect(a.cdiReturns[0]).toBeCloseTo(0.0004, 15)
    expect(a.cdiReturns[1]).toBeCloseTo(0.0011003, 15)
    expect(a.warnings).toEqual([])
  })

  it('252 dias de CDI a 0,050788% a.d. ≈ 13,65% no ano', () => {
    // (1 + 0,00050788)^252 − 1 = e^(252 × 0,00050775) − 1 = e^0,127953 − 1 ≈ 0,13650
    const b3 = weekdays('2024-01-01', '2024-12-31').slice(0, 253) // 253 datas → 252 intervalos
    const a = alignSeries({
      tickers: [CDI_TICKER],
      prices: {},
      benchmark: pricesOn(b3, wiggle),
      cdi: ratesOn(b3, () => 0.00050788),
      start: b3[0],
      end: b3[252],
    })
    expect(a.cdiReturns).toHaveLength(252)
    expect(cumulativeReturn(a.cdiReturns)).toBeCloseTo(0.1365, 4)
    expect(Math.abs(cumulativeReturn(a.cdiReturns) - 0.1365)).toBeLessThan(1e-4)
  })

  it('CDI ainda não publicado no fim: repete a última taxa e avisa (cdi-incompleto)', () => {
    // 10 pregões (9 intervalos); o CDI publicado vai só até b3[6] (atraso de publicação do BCB).
    // Intervalos 0..6 (b3[i] → b3[i+1]) contêm a taxa de b3[i]: 0,000400 … 0,000406.
    // Intervalos 7 e 8 não têm taxa publicada → repetem a última conhecida (0,000406, de b3[6]).
    const b3 = weekdays('2024-03-04', '2024-03-15')
    expect(b3).toHaveLength(10)
    const a = alignSeries({
      tickers: ['ITUB4'],
      prices: { ITUB4: pricesOn(b3, wiggle) },
      benchmark: pricesOn(b3, wiggle),
      cdi: ratesOn(b3.slice(0, 7), (i) => 0.0004 + i * 0.000001), // b3[0..6]: 0,000400 … 0,000406
      start: b3[0],
      end: b3[9],
    })
    expect(a.dates).toEqual(b3) // o fim NÃO é antecipado por falta de CDI
    // intervalos 0..6 têm taxa própria; 7 e 8 repetem a última (b3[6] = 0,000406)
    for (let i = 0; i < 7; i++) expect(a.cdiReturns[i]).toBeCloseTo(0.0004 + i * 0.000001, 15)
    expect(a.cdiReturns[7]).toBeCloseTo(0.000406, 15)
    expect(a.cdiReturns[8]).toBeCloseTo(0.000406, 15)
    const w = a.warnings.filter((x) => x.type === 'cdi-incompleto')
    expect(w).toHaveLength(1)
    expect(w[0].ticker).toBe(CDI_TICKER)
    expect(w[0].message).toContain('dos últimos 2 pregões')
    expect(w[0].message).toContain(formatDate(b3[6]))
  })
})

describe('preços dos ativos no calendário da B3', () => {
  const b3 = weekdays('2024-01-01', '2024-01-12') // 10 pregões (seg 01/01 a sex 12/01)

  it('dia sem preço é preenchido com o último preço (retorno zero) e gera um aviso agregado', () => {
    // O ativo não tem preço em b3[3] e b3[4]: os dois dias repetem o preço de b3[2].
    // retornos: r2 = p(b3[2])/p(b3[2]) − 1 = 0; r3 = 0; r4 = p(b3[5]) / p(b3[2]) − 1
    const full = pricesOn(b3, wiggle)
    const gappy = full.filter((_, i) => i !== 3 && i !== 4)
    const a = alignSeries({
      tickers: ['VALE3'],
      prices: { VALE3: gappy },
      benchmark: full,
      cdi: ratesOn(b3),
      start: b3[0],
      end: b3[9],
    })
    expect(a.dates).toEqual(b3)
    const r = a.assetReturns[0]
    expect(r[1]).toBeCloseTo(wiggle(2) / wiggle(1) - 1, 12)
    expect(r[2]).toBe(0)
    expect(r[3]).toBe(0)
    expect(r[4]).toBeCloseTo(wiggle(5) / wiggle(2) - 1, 12)
    const w = a.warnings.filter((x) => x.type === 'precos-preenchidos')
    expect(w).toHaveLength(1)
    expect(w[0].ticker).toBe('VALE3')
    expect(w[0].message).toContain('2 pregões')
  })

  it('datas do ativo fora do calendário mestre são ignoradas', () => {
    // Um preço num sábado (06/01) não cria pregão novo; segunda (08/01) tem preço próprio.
    const prices = [...pricesOn(b3, wiggle), { date: '2024-01-06', price: 999 }]
    const a = alignSeries({ tickers: ['WEGE3'], prices: { WEGE3: prices }, benchmark: pricesOn(b3, wiggle), cdi: ratesOn(b3), start: b3[0], end: b3[9] })
    expect(a.dates).toEqual(b3)
    expect(a.assetReturns[0][4]).toBeCloseTo(wiggle(5) / wiggle(4) - 1, 12)
    expect(a.warnings).toEqual([])
  })

  it('entrada fora de ordem, com data repetida e preço inválido, é limpa', () => {
    const bench = pricesOn(b3, wiggle).reverse()
    bench.push({ date: b3[2], price: Number.NaN }, { date: '2024-02-30', price: 50 })
    const asset = [...pricesOn(b3, wiggle), { date: b3[9], price: wiggle(9) }] // repetida (mesmo valor)
    const a = alignSeries({ tickers: ['ABEV3'], prices: { ABEV3: asset }, benchmark: bench, cdi: ratesOn(b3), start: b3[0], end: b3[9] })
    expect(a.dates).toEqual(b3)
    expect(a.benchmarkReturns[0]).toBeCloseTo(wiggle(1) / wiggle(0) - 1, 12)
    expect(a.assetReturns[0].every(Number.isFinite)).toBe(true)
  })

  it('o próprio Ibovespa pode ser um ativo (usa a série do benchmark)', () => {
    const a = alignSeries({ tickers: [BENCHMARK_TICKER], prices: {}, benchmark: pricesOn(b3, wiggle), cdi: ratesOn(b3), start: b3[0], end: b3[9] })
    expect(a.assetReturns[0]).toEqual(a.benchmarkReturns)
  })
})

describe('janela efetiva', () => {
  const b3 = weekdays('2024-01-01', '2024-02-29') // 44 pregões

  it('ativo com histórico mais curto: início ajustado (inicio-ajustado)', () => {
    // NOVO3 começa em b3[5]; os demais têm tudo. A simulação começa em b3[5].
    const a = alignSeries({
      tickers: ['BOVA11', 'NOVO3'],
      prices: { BOVA11: pricesOn(b3, wiggle), NOVO3: pricesOn(b3.slice(5), wiggle) },
      benchmark: pricesOn(b3, wiggle),
      cdi: ratesOn(b3),
      start: b3[0],
      end: b3[b3.length - 1],
    })
    expect(a.effectiveStart).toBe(b3[5])
    expect(a.dates).toEqual(b3.slice(5))
    expect(a.assetReturns[0]).toHaveLength(b3.length - 6)
    const w = a.warnings.find((x) => x.type === 'inicio-ajustado')
    expect(w?.ticker).toBe('NOVO3')
    expect(w?.message).toContain(formatDate(b3[5]))
    expect(w?.message).toContain(formatDate(b3[0]))
  })

  it('ativo que estreia num dia sem pregão começa no pregão seguinte', () => {
    // primeiro preço num sábado (06/01/2024) → primeiro pregão ≥ é segunda 08/01 (preço repetido do sábado)
    const prices = [{ date: '2024-01-06', price: 10 }, ...pricesOn(b3.slice(6), (i) => 10 + i)]
    const a = alignSeries({ tickers: ['IPO3'], prices: { IPO3: prices }, benchmark: pricesOn(b3, wiggle), cdi: ratesOn(b3), start: b3[0], end: b3[20] })
    expect(a.effectiveStart).toBe('2024-01-08')
    expect(a.warnings.some((x) => x.type === 'inicio-ajustado' && x.ticker === 'IPO3')).toBe(true)
  })

  it('CDI com histórico mais curto também limita o início', () => {
    const a = alignSeries({ tickers: ['BOVA11'], prices: { BOVA11: pricesOn(b3, wiggle) }, benchmark: pricesOn(b3, wiggle), cdi: ratesOn(b3.slice(3)), start: b3[0], end: b3[20] })
    expect(a.effectiveStart).toBe(b3[3])
    expect(a.warnings.find((x) => x.type === 'inicio-ajustado')?.ticker).toBe(CDI_TICKER)
  })

  it('histórico do Ibovespa mais curto que o pedido: avisa só se a diferença passar de 7 dias corridos', () => {
    const base = { tickers: [CDI_TICKER], prices: {}, benchmark: pricesOn(b3, wiggle), cdi: ratesOn(b3), end: b3[20] }
    const far = alignSeries({ ...base, start: '2023-11-01' })
    expect(far.effectiveStart).toBe(b3[0])
    expect(far.warnings.find((x) => x.type === 'inicio-ajustado')?.ticker).toBe(BENCHMARK_TICKER)
    // 30/12/2023 (sábado) → 01/01/2024: só 2 dias corridos, sem aviso
    expect(alignSeries({ ...base, start: '2023-12-30' }).warnings).toEqual([])
  })

  it(`fim: até ${MAX_TRAILING_FILL_DAYS} pregões de preço repetido são aceitos; além disso, o fim é antecipado (fim-ajustado)`, () => {
    const last = b3.length - 1
    const run = (gap: number) =>
      alignSeries({
        tickers: ['BOVA11', 'SUMIU3'],
        prices: { BOVA11: pricesOn(b3, wiggle), SUMIU3: pricesOn(b3.slice(0, last + 1 - gap), wiggle) },
        benchmark: pricesOn(b3, wiggle),
        cdi: ratesOn(b3),
        start: b3[0],
        end: b3[last],
      })
    // gap = 5: mantém o fim; os 5 últimos pregões repetem o preço (retorno zero)
    const ok = run(MAX_TRAILING_FILL_DAYS)
    expect(ok.effectiveEnd).toBe(b3[last])
    expect(ok.assetReturns[1].slice(-5)).toEqual([0, 0, 0, 0, 0])
    const filled = ok.warnings.find((x) => x.type === 'precos-preenchidos')
    expect(filled?.ticker).toBe('SUMIU3')
    expect(filled?.message).toContain('5 pregões')
    expect(ok.warnings.some((x) => x.type === 'fim-ajustado')).toBe(false)
    // gap = 6: o fim vira o último pregão com preço real do ativo
    const cut = run(MAX_TRAILING_FILL_DAYS + 1)
    expect(cut.effectiveEnd).toBe(b3[last - 6])
    expect(cut.dates).toEqual(b3.slice(0, last - 5))
    const w = cut.warnings.find((x) => x.type === 'fim-ajustado')
    expect(w?.ticker).toBe('SUMIU3')
    expect(w?.message).toContain(formatDate(b3[last - 6]))
    expect(cut.warnings.some((x) => x.type === 'precos-preenchidos')).toBe(false)
  })

  it('janela pedida é recortada nos pregões e tamanhos batem (n datas, n − 1 retornos)', () => {
    const a = alignSeries({
      tickers: ['BOVA11', CDI_TICKER],
      prices: { BOVA11: pricesOn(b3, wiggle) },
      benchmark: pricesOn(b3, wiggle),
      cdi: ratesOn(b3),
      start: '2024-01-06', // sábado → começa na segunda 08/01
      end: '2024-01-21', // domingo → termina na sexta 19/01
    })
    expect(a.effectiveStart).toBe('2024-01-08')
    expect(a.effectiveEnd).toBe('2024-01-19')
    const n = a.dates.length
    expect(n).toBe(10)
    expect(a.benchmarkReturns).toHaveLength(n - 1)
    expect(a.cdiReturns).toHaveLength(n - 1)
    for (const r of a.assetReturns) expect(r).toHaveLength(n - 1)
    expect(a.warnings).toEqual([])
  })
})

describe('alignSeries — erros com mensagem em português', () => {
  const b3 = weekdays('2024-01-01', '2024-01-31')
  const base = { tickers: ['BOVA11'], prices: { BOVA11: pricesOn(b3, wiggle) }, benchmark: pricesOn(b3, wiggle), cdi: ratesOn(b3), start: b3[0], end: b3[b3.length - 1] }

  it('valida entradas', () => {
    expect(() => alignSeries({ ...base, start: '2024-13-01' })).toThrow(/AAAA-MM-DD/)
    expect(() => alignSeries({ ...base, start: b3[5], end: b3[1] })).toThrow(/anterior/)
    expect(() => alignSeries({ ...base, tickers: [] })).toThrow(/pelo menos um ativo/)
    expect(() => alignSeries({ ...base, tickers: ['BOVA11', 'BOVA11'] })).toThrow(/mais de uma vez/)
    expect(() => alignSeries({ ...base, benchmark: [] })).toThrow(/Ibovespa/)
    expect(() => alignSeries({ ...base, cdi: [] })).toThrow(/CDI/)
    expect(() => alignSeries({ ...base, tickers: ['XPTO3'] })).toThrow(/XPTO3/)
    expect(() => alignSeries({ ...base, start: '2024-02-03', end: '2024-02-04' })).toThrow(/Não há pregões/)
  })

  it('ativo cujo histórico começa depois do fim do período', () => {
    expect(() => alignSeries({ ...base, prices: { BOVA11: pricesOn(['2024-03-01'], () => 10) } })).toThrow(/só começa em 01\/03\/2024/)
  })

  it('ativos sem período em comum', () => {
    expect(() =>
      alignSeries({
        ...base,
        tickers: ['BOVA11', 'VELHO3'],
        prices: { BOVA11: pricesOn(b3, wiggle), VELHO3: pricesOn(['2023-12-01', '2023-12-04'], () => 10) },
      }),
    ).toThrow(/período em comum/)
  })
})

describe('resolvePeriod', () => {
  const calendar = weekdays('2018-06-01', '2024-02-29') // termina numa quinta-feira, 29/02/2024 (bissexto)

  it('presets: fim = último pregão; início = primeiro pregão ≥ mesmo dia N anos antes (29/02 → 28/02)', () => {
    // 1 ano: 29/02/2024 − 1 ano = 28/02/2023 (terça) → é pregão
    expect(resolvePeriod('1a', calendar)).toEqual({ start: '2023-02-28', end: '2024-02-29' })
    // 3 anos: 28/02/2021 é domingo → primeiro pregão ≥ é segunda, 01/03/2021
    expect(resolvePeriod('3a', calendar)).toEqual({ start: '2021-03-01', end: '2024-02-29' })
    // 5 anos: 28/02/2019 (quinta)
    expect(resolvePeriod('5a', calendar)).toEqual({ start: '2019-02-28', end: '2024-02-29' })
  })

  it('aceita o calendário fora de ordem e ignora datas inválidas', () => {
    const shuffled = [...calendar].reverse()
    shuffled.push('2024-02-30')
    expect(resolvePeriod('1a', shuffled)).toEqual({ start: '2023-02-28', end: '2024-02-29' })
  })

  it('preset maior que o histórico começa no primeiro pregão disponível', () => {
    expect(resolvePeriod('5a', weekdays('2022-01-03', '2024-02-29')).start).toBe('2022-01-03')
  })

  it('personalizado: encaixa início e fim nos pregões', () => {
    // 03/06/2023 é sábado → 05/06 (segunda); 11/06/2023 é domingo → 09/06 (sexta)
    expect(resolvePeriod('personalizado', calendar, { start: '2023-06-03', end: '2023-06-11' })).toEqual({
      start: '2023-06-05',
      end: '2023-06-09',
    })
    // datas que já são pregões ficam como estão
    expect(resolvePeriod('personalizado', calendar, { start: '2020-01-02', end: '2020-12-30' })).toEqual({
      start: '2020-01-02',
      end: '2020-12-30',
    })
  })

  it('personalizado: erros', () => {
    expect(() => resolvePeriod('personalizado', calendar)).toThrow(/Informe as datas/)
    expect(() => resolvePeriod('personalizado', calendar, { start: '2023-06-01' })).toThrow(/Informe as datas/)
    expect(() => resolvePeriod('personalizado', calendar, { start: '2023-06-10', end: '2023-06-01' })).toThrow(/anterior/)
    expect(() => resolvePeriod('personalizado', calendar, { start: '2023-06-03', end: '2023-06-04' })).toThrow(/Não há pregões/)
    expect(() => resolvePeriod('1a', [])).toThrow(/Não há pregões/)
  })
})
