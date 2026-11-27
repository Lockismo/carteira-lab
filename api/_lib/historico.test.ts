import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiErrorBody, HistoricoResponse } from '../../src/types/api.js'
import { handle } from '../historico.js'

const NOW = new Date('2026-11-27T23:00:00Z')

/** Resposta do Yahoo com 30 pregões e um provento. */
function yahooFixture(closes: number[], dividendIndex?: number) {
  const timestamps: number[] = []
  const d = new Date('2026-09-01T13:00:00Z')
  while (timestamps.length < closes.length) {
    const wd = d.getUTCDay()
    if (wd !== 0 && wd !== 6) timestamps.push(d.getTime() / 1000)
    d.setUTCDate(d.getUTCDate() + 1)
  }
  const dividends: Record<string, { amount: number; date: number }> = {}
  if (dividendIndex !== undefined) dividends[String(timestamps[dividendIndex])] = { amount: 1, date: timestamps[dividendIndex] }
  return {
    chart: {
      result: [
        {
          meta: { currency: 'BRL', symbol: 'HGLG11.SA', longName: 'Pátria Log FII' },
          timestamp: timestamps,
          events: { dividends },
          indicators: { quote: [{ close: closes, volume: closes.map(() => 1000) }] },
        },
      ],
      error: null,
    },
  }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

describe('GET /api/historico', () => {
  beforeEach(() => {
    delete process.env.PRICE_PROVIDER
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  it('200: devolve pontos de retorno total, avisos e cache de 12 h na CDN', async () => {
    const closes = Array.from({ length: 30 }, () => 100)
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(yahooFixture(closes, 10)))
    const res = await handle(new Request('http://x/api/historico?ticker=hglg11'), NOW)
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toContain('s-maxage=43200')
    const body = (await res.json()) as HistoricoResponse
    expect(body.ticker).toBe('HGLG11')
    expect(body.points).toHaveLength(30)
    // Preço constante em 100 com provento de 1 no pregão 10: retorno total de +1% ali
    expect(body.points[9][1]).toBeCloseTo(100, 6)
    expect(body.points[10][1]).toBeCloseTo(101, 6)
    expect(String(fetchMock.mock.calls[0][0])).toContain('/v8/finance/chart/HGLG11.SA?')
  })

  it('404 TICKER_NAO_ENCONTRADO com cache curto', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      json({ chart: { result: null, error: { code: 'Not Found', description: 'No data found' } } }, 404),
    )
    const res = await handle(new Request('http://x/api/historico?ticker=XXXX99'), NOW)
    expect(res.status).toBe(404)
    expect(res.headers.get('cache-control')).toContain('s-maxage=3600')
    expect(((await res.json()) as ApiErrorBody).error.code).toBe('TICKER_NAO_ENCONTRADO')
  })

  it('400 para ticker inválido, sem chamar a fonte', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
    const res = await handle(new Request('http://x/api/historico?ticker=lixo!'), NOW)
    expect(res.status).toBe(400)
    expect(((await res.json()) as ApiErrorBody).error.code).toBe('TICKER_INVALIDO')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('405 para método diferente de GET/HEAD', async () => {
    const res = await handle(new Request('http://x/api/historico?ticker=PETR4', { method: 'POST' }), NOW)
    expect(res.status).toBe(405)
  })

  it('502 FONTE_INDISPONIVEL quando os dois hosts do Yahoo falham, sem cache', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('erro', { status: 500 }))
    const res = await handle(new Request('http://x/api/historico?ticker=PETR4'), NOW)
    expect(res.status).toBe(502)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(((await res.json()) as ApiErrorBody).error.code).toBe('FONTE_INDISPONIVEL')
    expect(fetchMock).toHaveBeenCalledTimes(2) // query1 e query2
  })
})
