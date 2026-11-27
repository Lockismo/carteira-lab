/**
 * Provedor opcional brapi.dev (API brasileira oficial; 5+ anos de histórico exigem o plano Pro).
 * Ativado com PRICE_PROVIDER=brapi e BRAPI_TOKEN nas variáveis de ambiente da Vercel.
 *
 * A brapi já entrega `adjustedClose` com proventos e desdobramentos embutidos, então a
 * série é marcada como "retorno total" e os proventos não são somados de novo.
 * O token vai só no cabeçalho Authorization e nunca é registrado em log.
 */
import { z } from 'zod'
import type { QualityIssue } from '../../src/types/api.js'
import { formatDateBR, toSaoPauloDate } from './dates.js'
import { fetchUpstream, readJson } from './http.js'
import { ProviderError, type RawSeries } from './types.js'
import { IBOVESPA } from './validate.js'

const BASE = 'https://brapi.dev/api/v2/stocks/historical'

const PointSchema = z.object({
  date: z.number(),
  close: z.number().nullish(),
  adjustedClose: z.number().nullish(),
  volume: z.number().nullish(),
})

const BrapiSchema = z.object({
  results: z
    .array(
      z.object({
        symbol: z.string().nullish(),
        longName: z.string().nullish(),
        shortName: z.string().nullish(),
        currency: z.string().nullish(),
        data: z.object({ historicalDataPrice: z.array(PointSchema).nullish() }).nullish(),
        historicalDataPrice: z.array(PointSchema).nullish(),
      }),
    )
    .nullish(),
})

/** A brapi tem dois formatos de erro: {error:true, code, message} e {success:false, error:{issues}}. */
function errorCode(body: unknown): string | undefined {
  if (body && typeof body === 'object' && 'code' in body && typeof (body as { code: unknown }).code === 'string') {
    return (body as { code: string }).code
  }
  return undefined
}

export async function fetchBrapiSeries(ticker: string, token: string | undefined): Promise<RawSeries> {
  const url = `${BASE}?symbols=${encodeURIComponent(ticker)}&range=max&interval=1d&sortOrder=asc`
  const headers: Record<string, string> = { Accept: 'application/json' }
  // Sem token, a brapi só atende os tickers de teste (PETR4, VALE3, ITUB4, MGLU3)
  if (token) headers.Authorization = `Bearer ${token}`

  let response: Response
  let body: unknown
  try {
    response = await fetchUpstream(url, headers)
    body = await readJson(response)
  } catch (err) {
    throw new ProviderError('indisponivel', `brapi: ${err instanceof Error ? err.message : String(err)}`, { cause: err })
  }

  const status = response.status
  const code = errorCode(body)
  if (status === 401) {
    throw new ProviderError('configuracao', `brapi: HTTP 401 ${code ?? ''}`, {
      status,
      userMessage: 'O token da brapi.dev não está configurado ou é inválido. Confira BRAPI_TOKEN na Vercel.',
    })
  }
  if (status === 404) throw new ProviderError('nao-encontrado', `brapi: ${ticker} não encontrado`, { status })
  if (status === 400 || status === 403) {
    throw new ProviderError('indisponivel', `brapi: HTTP ${status} ${code ?? ''}`, {
      status,
      userMessage:
        'O plano atual da brapi.dev não permite este histórico. Para 5 anos de dados é preciso o plano Pro.',
    })
  }
  if (!response.ok) throw new ProviderError('indisponivel', `brapi: HTTP ${status}`, { status })

  const parsed = BrapiSchema.safeParse(body)
  if (!parsed.success) throw new ProviderError('resposta-invalida', 'brapi: JSON fora do formato esperado', { status })
  const result = parsed.data.results?.[0]
  if (!result) throw new ProviderError('nao-encontrado', `brapi: sem resultado para ${ticker}`, { status })
  const points = (result.data?.historicalDataPrice ?? result.historicalDataPrice ?? []).slice().sort((a, b) => a.date - b.date)

  // Preço de retorno total = adjustedClose; quando faltar, usamos close e avisamos
  const issues: QualityIssue[] = []
  const dates = points.map((p) => toSaoPauloDate(p.date))
  const closes = points.map((p, i) => {
    if (p.adjustedClose != null && Number.isFinite(p.adjustedClose)) return p.adjustedClose
    if (p.close != null) {
      issues.push({
        type: 'lacuna-preenchida',
        start: dates[i],
        end: dates[i],
        message: `Preço ajustado ausente na brapi em ${formatDateBR(dates[i])}: usamos o fechamento sem ajuste.`,
      })
      return p.close
    }
    return null
  })

  return {
    ticker,
    name: ticker === IBOVESPA ? 'Ibovespa' : (result.longName ?? result.shortName ?? null),
    currency: result.currency || 'BRL',
    source: 'brapi',
    isIndex: ticker === IBOVESPA,
    closesAreTotalReturn: true,
    dates,
    closes,
    volumes: points.map((p) => p.volume ?? null),
    dividends: [],
    issues,
  }
}
