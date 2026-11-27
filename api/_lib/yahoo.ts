/**
 * Provedor Yahoo Finance (API "chart", NÃO oficial e sem garantia de disponibilidade).
 *
 * Chamado só pelo servidor (o navegador esbarraria em CORS). Usamos o fechamento
 * ajustado por desdobramentos (`close`) e os proventos (`events.dividends`); o
 * retorno total é montado por nós em totalReturn.ts, porque o `adjclose` do Yahoo
 * fica corrompido junto com os erros de preço.
 */
import { z } from 'zod'
import { toSaoPauloDate } from './dates.js'
import { BROWSER_USER_AGENT, fetchUpstream, readJson, sleep } from './http.js'
import { ProviderError, type DividendEvent, type RawSeries } from './types.js'
import { IBOVESPA, toYahooSymbol } from './validate.js'

/** Hosts fixos: o segundo é usado só como nova tentativa (rede, 5xx, 429). */
export const YAHOO_HOSTS = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'] as const

/** 01/01/2000 00:00 em São Paulo (03:00 UTC): início do histórico pedido. */
export const HISTORY_START_EPOCH = Date.UTC(2000, 0, 1, 3, 0, 0) / 1000

const RETRY_DELAY_MS = 300

const HEADERS: Record<string, string> = {
  'User-Agent': BROWSER_USER_AGENT,
  Accept: 'application/json,text/plain,*/*',
  'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
}

const nullableNumber = z.number().nullable()

/** Só os campos que usamos; o resto da resposta é ignorado. */
const YahooChartSchema = z.object({
  chart: z.object({
    result: z
      .array(
        z.object({
          meta: z.object({
            currency: z.string().nullish(),
            symbol: z.string().nullish(),
            longName: z.string().nullish(),
            shortName: z.string().nullish(),
            instrumentType: z.string().nullish(),
          }),
          timestamp: z.array(z.number()).nullish(),
          events: z
            .object({
              dividends: z.record(z.string(), z.object({ amount: z.number(), date: z.number() })).nullish(),
            })
            .nullish(),
          indicators: z.object({
            quote: z.array(
              z.object({
                close: z.array(nullableNumber).nullish(),
                volume: z.array(nullableNumber).nullish(),
              }),
            ),
          }),
        }),
      )
      .nullish(),
    error: z.object({ code: z.string().nullish(), description: z.string().nullish() }).nullish(),
  }),
})

type YahooResult = NonNullable<z.infer<typeof YahooChartSchema>['chart']['result']>[number]

export function buildYahooPath(ticker: string, now: Date): string {
  const symbol = encodeURIComponent(toYahooSymbol(ticker))
  const period2 = Math.floor(now.getTime() / 1000)
  return (
    `/v8/finance/chart/${symbol}?period1=${HISTORY_START_EPOCH}&period2=${period2}` +
    '&interval=1d&events=div%2Csplits&includeAdjustedClose=false'
  )
}

function describe(err: unknown): string {
  return err instanceof Error ? `${err.name}: ${err.message}` : String(err)
}

function cleanName(value: string | null | undefined): string | null {
  const name = value?.replace(/\s+/g, ' ').trim()
  return name ? name : null
}

/** Converte o resultado validado do Yahoo para a série bruta comum. */
export function yahooResultToRaw(ticker: string, result: YahooResult): RawSeries {
  const timestamps = result.timestamp ?? []
  const quote = result.indicators.quote[0]
  const closes = quote?.close ?? []
  const volumes = quote?.volume ?? []
  if (timestamps.length > 0 && closes.length !== timestamps.length) {
    throw new ProviderError('resposta-invalida', `yahoo: ${timestamps.length} datas e ${closes.length} preços`)
  }

  const dividends: DividendEvent[] = Object.values(result.events?.dividends ?? {})
    .map((d) => ({ date: toSaoPauloDate(d.date), amount: d.amount }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))

  const meta = result.meta
  return {
    ticker,
    name: ticker === IBOVESPA ? 'Ibovespa' : (cleanName(meta.longName) ?? cleanName(meta.shortName)),
    currency: meta.currency?.trim() || 'BRL',
    source: 'yahoo',
    isIndex: ticker === IBOVESPA || meta.instrumentType === 'INDEX',
    closesAreTotalReturn: false,
    dates: timestamps.map(toSaoPauloDate),
    closes: timestamps.map((_, i) => closes[i] ?? null),
    volumes: timestamps.map((_, i) => volumes[i] ?? null),
    dividends,
    issues: [],
  }
}

/**
 * Baixa o histórico diário desde 2000. Tenta query1 e, em falha transitória
 * (rede/tempo, 429, 5xx, 401/403 ou JSON inválido), uma vez query2.
 */
export async function fetchYahooSeries(ticker: string, now: Date): Promise<RawSeries> {
  const path = buildYahooPath(ticker, now)
  let lastError: ProviderError | undefined

  for (let attempt = 0; attempt < YAHOO_HOSTS.length; attempt++) {
    const host = YAHOO_HOSTS[attempt]
    if (attempt > 0) await sleep(RETRY_DELAY_MS)

    let response: Response
    let body: unknown
    try {
      response = await fetchUpstream(`https://${host}${path}`, HEADERS)
      body = await readJson(response)
    } catch (err) {
      lastError = new ProviderError('indisponivel', `yahoo ${host}: ${describe(err)}`, { cause: err })
      continue
    }

    const parsed = YahooChartSchema.safeParse(body)
    const chartError = parsed.success ? parsed.data.chart.error : undefined
    const status = response.status

    if (status === 404 || chartError?.code === 'Not Found') {
      throw new ProviderError('nao-encontrado', `yahoo ${host}: ${ticker} não encontrado (HTTP ${status})`, { status })
    }
    if (status === 429 || status >= 500 || status === 401 || status === 403) {
      lastError = new ProviderError('indisponivel', `yahoo ${host}: HTTP ${status}`, { status })
      continue
    }
    if (status === 400 && chartError) {
      // Ex.: "Data doesn't exist for startDate..." (ativo sem negócios no período)
      throw new ProviderError('sem-dados', `yahoo ${host}: ${chartError.description ?? 'Bad Request'}`, { status })
    }
    if (!response.ok) {
      throw new ProviderError('indisponivel', `yahoo ${host}: HTTP ${status} inesperado`, { status })
    }
    if (!parsed.success) {
      lastError = new ProviderError('resposta-invalida', `yahoo ${host}: JSON fora do formato esperado`, { status })
      continue
    }
    if (chartError) {
      lastError = new ProviderError('indisponivel', `yahoo ${host}: ${chartError.code ?? 'erro'} ${chartError.description ?? ''}`)
      continue
    }
    const result = parsed.data.chart.result?.[0]
    if (!result) {
      throw new ProviderError('nao-encontrado', `yahoo ${host}: resposta sem resultado para ${ticker}`, { status })
    }
    return yahooResultToRaw(ticker, result)
  }

  throw lastError ?? new ProviderError('indisponivel', 'yahoo: nenhuma tentativa concluída')
}
