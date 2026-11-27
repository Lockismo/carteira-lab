import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchCdiDaily, fetchIpcaMonthly, isoToSgsDate, parseSgs, sgsDateToISO, yearChunks } from './bcb'
import { clearCache, setCached } from './cache'
import { DataError, toUserMessage } from './errors'
import { fetchPriceSeries } from './prices'
import { normalizeTicker, searchLocal, searchTickers, toAssetKind } from './tickers'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

afterEach(async () => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  await clearCache()
})

describe('Banco Central (SGS)', () => {
  it('converte datas e valores (texto em % → decimal)', () => {
    expect(sgsDateToISO('03/11/2026')).toBe('2026-11-03')
    expect(isoToSgsDate('2026-11-03')).toBe('03/11/2026')
    expect(parseSgs([{ data: '03/11/2026', valor: '0.050788' }])).toEqual([['2026-11-03', 0.00050788]])
    expect(parseSgs('<html>bloqueado</html>')).toBeNull()
  })

  it('divide a janela em blocos anuais sem passar de hoje', () => {
    expect(yearChunks('2024-06-10', '2026-12-31', '2026-11-27')).toEqual([
      { year: 2024, from: '2024-01-01', to: '2024-12-31' },
      { year: 2025, from: '2025-01-01', to: '2025-12-31' },
      { year: 2026, from: '2026-01-01', to: '2026-11-27' },
    ])
    expect(yearChunks('2027-01-01', '2027-02-01', '2026-11-27')).toEqual([])
  })

  it('busca o CDI por ano, filtra a janela e trata 404 "Value(s) not found" como vazio', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.includes('01/01/2025')) {
        return json([
          { data: '30/12/2025', valor: '0.055131' },
          { data: '31/12/2025', valor: '0.055131' },
        ])
      }
      return json({ erro: { statusCode: 404, detail: 'Value(s) not found' } }, 404)
    })
    const cdi = await fetchCdiDaily('2025-12-31', '2026-01-05')
    expect(cdi).toEqual([{ date: '2025-12-31', rate: 0.00055131 }])
    // Nenhum cabeçalho próprio (evita o preflight que o SGS recusa)
    for (const call of fetchMock.mock.calls) expect((call[1] as RequestInit | undefined)?.headers).toBeUndefined()
  })

  it('tenta de novo quando o SGS devolve HTML com status 200', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    let calls = 0
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      calls++
      return calls === 1 ? new Response('<html>Requisição inválida!</html>', { status: 200 }) : json([{ data: '02/01/2024', valor: '0.043739' }])
    })
    const promise = fetchCdiDaily('2024-01-02', '2024-01-02')
    await vi.advanceTimersByTimeAsync(1_500)
    await expect(promise).resolves.toEqual([{ date: '2024-01-02', rate: 0.00043739 }])
    expect(calls).toBe(2)
  })

  it('IPCA mensal vira { month, rate } e inclui o mês inicial', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      json([
        { data: '01/09/2026', valor: '0.82' },
        { data: '01/10/2026', valor: '0.14' },
      ]),
    )
    const ipca = await fetchIpcaMonthly('2026-09-15', '2026-11-27')
    expect(ipca).toEqual([
      { month: '2026-09', rate: 0.0082 },
      { month: '2026-10', rate: 0.0014 },
    ])
    expect(String(fetchMock.mock.calls[0][0])).toContain('bcdata.sgs.433')
  })
})

describe('preços (/api/historico)', () => {
  const body = {
    ticker: 'PETR4',
    name: 'Petrobras',
    currency: 'BRL',
    source: 'yahoo',
    points: [
      ['2026-11-25', 40],
      ['2026-11-26', 41],
    ],
    quality: [],
    generatedAt: '2026-11-27T00:00:00Z',
  }

  it('converte a resposta e usa o cache "fresco" sem chamar a rede de novo', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(body))
    const s = await fetchPriceSeries('petr4')
    expect(s.points).toEqual([
      { date: '2026-11-25', price: 40 },
      { date: '2026-11-26', price: 41 },
    ])
    await fetchPriceSeries('PETR4')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('API fora do ar (503) + cópia antiga → devolve a cópia marcada como stale', async () => {
    await setCached('precos:PETR4', body)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.now() + 13 * 60 * 60 * 1000) // a cópia passou de 12 h
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ error: { code: 'FONTE_INDISPONIVEL', message: 'fora' } }, 503))
    const s = await fetchPriceSeries('PETR4')
    expect(s.stale).toBe(true)
  })

  it('404 vira DataError TICKER_NAO_ENCONTRADO com a mensagem da API', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      json({ error: { code: 'TICKER_NAO_ENCONTRADO', message: 'Não encontramos o ativo XXXX99 na fonte de dados. Confira o ticker.' } }, 404),
    )
    const err = await fetchPriceSeries('XXXX99').catch((e: unknown) => e)
    expect(err).toBeInstanceOf(DataError)
    expect((err as DataError).code).toBe('TICKER_NAO_ENCONTRADO')
    expect(toUserMessage(err)).toContain('XXXX99')
  })

  it('ticker inválido é recusado antes da rede', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
    await expect(fetchPriceSeries('lixo!')).rejects.toMatchObject({ code: 'TICKER_INVALIDO' })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('busca de tickers', () => {
  it('normaliza e classifica', () => {
    expect(normalizeTicker('hglg11.sa')).toBe('HGLG11')
    expect(normalizeTicker('bvsp')).toBe('^BVSP')
    expect(toAssetKind('fund', 'fii')).toBe('fii')
    expect(toAssetKind('fund', 'etf')).toBe('etf')
    expect(toAssetKind('stock', 'unit')).toBe('acao')
  })

  it('usa a brapi e deixa os nomes legíveis', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      json({ results: [{ symbol: 'PETR4', name: 'PETROLEO BRASILEIRO S.A. PETROBRAS', assetType: 'stock', subType: 'stock' }] }),
    )
    const r = await searchTickers('petr')
    expect(r[0]).toMatchObject({ ticker: 'PETR4', kind: 'acao', name: 'Petroleo Brasileiro S.A. Petrobras' })
  })

  it('cai na lista local se a brapi falhar', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'))
    const r = await searchTickers('knri')
    expect(r[0].ticker).toBe('KNRI11')
    expect(searchLocal('shopping').map((a) => a.ticker)).toContain('VISC11')
  })
})
