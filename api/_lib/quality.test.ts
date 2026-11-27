import { describe, expect, it } from 'vitest'
import { toSaoPauloDate } from './dates.js'
import { attachDividends, cleanSeries, detectStaleRuns, fillGaps, repairSpikes } from './quality.js'
import { dailyTotalReturns, totalReturnIndex } from './totalReturn.js'
import type { RawSeries } from './types.js'
import { normalizeTicker, toYahooSymbol } from './validate.js'

/** Dias úteis consecutivos (seg–sex) a partir de uma data. */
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

/** Preços com ruído pequeno e determinístico (±0,5%) em torno de `level`. */
function noisy(level: number, n: number): number[] {
  return Array.from({ length: n }, (_, i) => level * (1 + 0.005 * Math.sin(i * 1.7)))
}

function raw(dates: string[], closes: (number | null)[], volumes?: (number | null)[], extra: Partial<RawSeries> = {}): RawSeries {
  return {
    ticker: 'TEST11',
    name: 'Teste',
    currency: 'BRL',
    source: 'yahoo',
    isIndex: false,
    closesAreTotalReturn: false,
    dates,
    closes,
    volumes: volumes ?? closes.map(() => 1000),
    dividends: [],
    issues: [],
    ...extra,
  }
}

const NOW = new Date('2026-11-27T23:00:00Z') // 20:00 em São Paulo

describe('repairSpikes — erro real do XPML11 (R$ 110 → R$ 1,07 → R$ 109)', () => {
  it('corrige o pico que se reverte e registra o aviso', () => {
    const dates = weekdays('2025-12-01', 40)
    const closes = noisy(110, 40)
    closes[30] = 1.068
    closes[31] = 1.06
    closes[32] = 1.07
    closes[33] = 109.58
    const r = repairSpikes(dates, closes)
    expect(r.closes[30]).toBeCloseTo(closes[29], 10)
    expect(r.closes[32]).toBeCloseTo(closes[29], 10)
    expect(r.closes[33]).toBe(109.58)
    expect(r.issues).toHaveLength(1)
    expect(r.issues[0]).toMatchObject({ type: 'pico-corrigido', start: dates[30], end: dates[32] })
  })

  it('NÃO corrige uma queda real que não volta (SMAL11 −28% em 26/10/2026)', () => {
    const dates = weekdays('2026-09-01', 40)
    const closes = [...noisy(137, 30), ...noisy(98.8, 10)]
    const clean = cleanSeries(raw(dates, closes), NOW)
    expect(clean.closes[30]).toBeCloseTo(closes[30], 10)
    expect(clean.issues.map((i) => i.type)).toEqual(['movimento-extremo'])
  })

  it('NÃO corrige crise real que se reverte, mas é compatível com a volatilidade (salto < 10σ)', () => {
    const dates = weekdays('2020-02-03', 30)
    // ativo muito volátil (±12% ao dia) com um salto de +22% que volta no dia seguinte
    const closes = Array.from({ length: 30 }, (_, i) => 100 * (i % 2 === 0 ? 1 : 1.12))
    closes[25] = closes[24] * 1.22
    closes[26] = closes[24]
    const r = repairSpikes(dates, closes)
    expect(r.issues).toHaveLength(0)
  })
})

describe('detectStaleRuns — ETFs de renda fixa congelados (IMAB11)', () => {
  it('sinaliza ≥ 10 pregões com o mesmo preço e volume zero', () => {
    const dates = weekdays('2022-03-01', 30)
    const closes = [...noisy(80, 5), ...Array(15).fill(79.5), ...noisy(81, 10)]
    const volumes = [...Array(5).fill(1000), ...Array(15).fill(0), ...Array(10).fill(1000)]
    const issues = detectStaleRuns(dates, closes, volumes, Array(30).fill(false))
    expect(issues).toHaveLength(1)
    expect(issues[0]).toMatchObject({ type: 'dados-congelados', start: dates[5], end: dates[19] })
  })

  it('não sinaliza volume zero esporádico com preço variando (como no ^BVSP)', () => {
    const dates = weekdays('2024-01-01', 30)
    const closes = noisy(130000, 30)
    const volumes = closes.map((_, i) => (i % 3 === 0 ? 0 : 1e7))
    expect(detectStaleRuns(dates, closes, volumes, Array(30).fill(false))).toHaveLength(0)
  })
})

describe('lacunas e proventos', () => {
  it('preenche pregão sem preço com o último válido e agrupa o aviso', () => {
    const dates = weekdays('2024-01-01', 6)
    const g = fillGaps({ dates, closes: [10, null, null, 11, 12, 13], volumes: Array(6).fill(1) }, { dropEmpty: false })
    expect(g.closes).toEqual([10, 10, 10, 11, 12, 13])
    expect(g.issues).toHaveLength(1)
    expect(g.issues[0]).toMatchObject({ type: 'lacuna-preenchida', start: dates[1], end: dates[2] })
  })

  it('em índices, barra vazia é feriado e é removida', () => {
    const dates = weekdays('2024-01-01', 4)
    const g = fillGaps({ dates, closes: [10, null, 11, 12], volumes: Array(4).fill(1) }, { dropEmpty: true })
    expect(g.dates).toEqual([dates[0], dates[2], dates[3]])
  })

  it('provento em dia sem pregão vai para o próximo pregão', () => {
    // 2024-01-05 é sexta; provento datado no sábado 06/01 → segunda 08/01
    const dates = ['2024-01-04', '2024-01-05', '2024-01-08']
    const perDay = attachDividends(dates, [{ date: '2024-01-06', amount: 0.8 }])
    expect(perDay).toEqual([[], [], [0.8]])
  })

  it('descarta provento implausível (> 25% do preço)', () => {
    const dates = weekdays('2024-01-01', 30)
    const clean = cleanSeries(raw(dates, noisy(10, 30), undefined, { dividends: [{ date: dates[10], amount: 5 }] }), NOW)
    expect(clean.dividends[10]).toBe(0)
    expect(clean.issues.some((i) => i.type === 'provento-descartado')).toBe(true)
  })
})

describe('retorno total (fechamento + proventos)', () => {
  it('conta à mão: 100 → 99 com provento de 1,00 = retorno de 0%', () => {
    // r = (99 + 1) / 100 − 1 = 0
    expect(dailyTotalReturns([100, 99], [0, 1])).toEqual([0])
    // índice: I0 = 100; I1 = 100 × (1 + 0) = 100; dia 3: 99 → 108,9 sem provento = +10%
    const idx = totalReturnIndex([100, 99, 108.9], [0, 1, 0])
    expect(idx[1]).toBeCloseTo(100, 10)
    expect(idx[2]).toBeCloseTo(110, 10)
  })
})

describe('validação e datas', () => {
  it.each([
    ['petr4', 'PETR4'],
    [' BOVA11 ', 'BOVA11'],
    ['hglg11.sa', 'HGLG11'],
    ['AAPL34', 'AAPL34'],
    ['B5P211', 'B5P211'],
    ['^BVSP', '^BVSP'],
    ['bvsp', '^BVSP'],
    ['%5EBVSP', '^BVSP'],
  ])('normaliza %s → %s', (input, expected) => {
    expect(normalizeTicker(input)).toBe(expected)
  })

  it.each(['', 'lixo!', 'PETR', '../etc', 'PETR4?x=1', 'ABCDEFGHIJK1'])('rejeita %s', (input) => {
    expect(normalizeTicker(input)).toBeNull()
  })

  it('símbolo do Yahoo', () => {
    expect(toYahooSymbol('PETR4')).toBe('PETR4.SA')
    expect(toYahooSymbol('^BVSP')).toBe('^BVSP')
  })

  it('converte timestamps para o dia de pregão em São Paulo, inclusive no horário de verão', () => {
    // Yahoo: ~10:00 de Brasília (13:00 UTC)
    expect(toSaoPauloDate(Date.UTC(2026, 10, 26, 13) / 1000)).toBe('2026-11-26')
    // brapi: 00:00 de Brasília. Em 03/12/2018 vigorava o horário de verão (UTC−2): 02:00 UTC
    expect(toSaoPauloDate(Date.UTC(2018, 11, 3, 2) / 1000)).toBe('2018-12-03')
    // Um deslocamento fixo de −3 h erraria esse dia (cairia em 02/12)
  })

  it('descarta a barra de hoje antes das 19h de São Paulo', () => {
    const dates = ['2026-11-25', '2026-11-26', '2026-11-27']
    const before = cleanSeries(raw(dates, [10, 11, 12]), new Date('2026-11-27T15:00:00Z')) // 12:00 SP
    const after = cleanSeries(raw(dates, [10, 11, 12]), new Date('2026-11-27T23:00:00Z')) // 20:00 SP
    expect(before.dates).toEqual(['2026-11-25', '2026-11-26'])
    expect(after.dates).toHaveLength(3)
  })
})
