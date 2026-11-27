/**
 * Preços históricos (retorno total) vindos da nossa função /api/historico.
 *
 * Estratégia de cache (IndexedDB, chave 'v1:precos:<TICKER>'):
 * - cópia com menos de 12 h → usada direto, sem rede (preço diário só muda 1×/dia);
 * - cópia mais velha → buscamos de novo; se a API falhar por motivo transitório
 *   (rede, tempo esgotado, 5xx), devolvemos a cópia antiga marcada `stale: true`
 *   para o app continuar funcionando e avisar o usuário;
 * - respostas 400/404 da API (ticker inválido ou inexistente) nunca usam cópia antiga:
 *   o erro é do pedido, não da disponibilidade.
 */
import { BENCHMARK_TICKER, type HistoricoResponse, type PriceSeries } from '../../types'
import { getCached, setCached } from './cache'
import { DataError, type DataErrorCode } from './errors'
import { parseJson, timedFetch } from './http'
import { ApiErrorBodySchema, HistoricoResponseSchema } from './schemas'
import { normalizeTicker } from './tickers'

/** Cópia "fresca" por 12 h: mesmo prazo do cache da CDN na função. */
export const PRICE_FRESH_MS = 12 * 60 * 60 * 1000

/** A função espera até 2 × 12 s pela fonte; 35 s cobre isso com folga. */
const API_TIMEOUT_MS = 35_000

export interface FetchOptions {
  signal?: AbortSignal
}

function cacheKey(ticker: string): string {
  return `precos:${ticker}`
}

function toSeries(data: HistoricoResponse, stale: boolean): PriceSeries {
  const series: PriceSeries = {
    ticker: data.ticker,
    name: data.name,
    currency: data.currency,
    source: data.source,
    points: data.points.map(([date, price]) => ({ date, price })),
    quality: data.quality,
    fetchedAt: data.generatedAt,
  }
  if (stale) series.stale = true
  return series
}

/**
 * Objetos do cache já validados nesta sessão (o cache em memória devolve sempre a
 * mesma referência): evita revalidar milhares de pontos a cada leitura.
 */
const validated = new WeakMap<object, HistoricoResponse>()

async function readCache(ticker: string): Promise<{ data: HistoricoResponse; storedAt: number } | null> {
  const entry = await getCached<unknown>(cacheKey(ticker))
  if (!entry || typeof entry.value !== 'object' || entry.value === null) return null
  let data = validated.get(entry.value)
  if (!data) {
    // O que está no disco pode ser de outra versão do app: validamos antes de usar
    const parsed = HistoricoResponseSchema.safeParse(entry.value)
    if (!parsed.success) return null
    data = parsed.data
    validated.set(entry.value, data)
  }
  if (data.ticker !== ticker || data.points.length === 0) return null
  return { data, storedAt: entry.storedAt }
}

/** Códigos de erro da API que dizem respeito ao PEDIDO (o ativo), não à disponibilidade. */
const REQUEST_ERRORS: Partial<Record<string, DataErrorCode>> = {
  TICKER_INVALIDO: 'TICKER_INVALIDO',
  TICKER_NAO_ENCONTRADO: 'TICKER_NAO_ENCONTRADO',
  SEM_DADOS: 'SEM_DADOS',
}

/**
 * Converte uma resposta de erro da API em DataError.
 * `final` = erro definitivo do pedido (não adianta usar cópia antiga nem tentar de novo).
 */
function apiError(status: number, text: string, ticker: string): { error: DataError; final: boolean } {
  const body = ApiErrorBodySchema.safeParse(parseJson(text))
  const detail = `/api/historico ${ticker}: HTTP ${status}`
  if (body.success) {
    const { code, message } = body.data.error
    const requestCode = REQUEST_ERRORS[code]
    if (requestCode && status >= 400 && status < 500) {
      return { error: new DataError(requestCode, { ticker, userMessage: message, status, detail: `${detail} ${code}` }), final: true }
    }
    const dataCode: DataErrorCode = code === 'CONFIGURACAO' ? 'CONFIGURACAO' : 'FONTE_INDISPONIVEL'
    return { error: new DataError(dataCode, { ticker, userMessage: message, status, detail: `${detail} ${code}` }), final: false }
  }
  // Sem corpo no formato da API (ex.: página HTML da hospedagem): problema de infraestrutura
  return { error: new DataError('FONTE_INDISPONIVEL', { ticker, status, detail }), final: false }
}

/**
 * Série de preços de retorno total de um ativo da B3 (ou do Ibovespa, '^BVSP').
 * Lança DataError; o cancelamento pelo `signal` é repassado como AbortError.
 */
export async function fetchPriceSeries(ticker: string, opts: FetchOptions = {}): Promise<PriceSeries> {
  const t = normalizeTicker(ticker)
  if (!t) throw new DataError('TICKER_INVALIDO', { ticker: ticker.trim().slice(0, 20) || undefined })

  const cached = await readCache(t)
  const age = cached ? Date.now() - cached.storedAt : Infinity
  if (cached && age >= 0 && age < PRICE_FRESH_MS) return toSeries(cached.data, false)

  /** Falha transitória: usa a cópia antiga, se existir; senão, propaga o erro. */
  const fallback = (error: DataError): PriceSeries => {
    if (cached) return toSeries(cached.data, true)
    throw error
  }

  let status: number
  let text: string
  try {
    const response = await timedFetch(`/api/historico?ticker=${encodeURIComponent(t)}`, {
      signal: opts.signal,
      timeoutMs: API_TIMEOUT_MS,
      ticker: t,
    })
    status = response.status
    text = response.text
  } catch (err) {
    // Cancelamento do chamador não é falha: repassamos sem usar cache
    if (err instanceof DataError) return fallback(err)
    throw err
  }

  if (status < 200 || status >= 300) {
    const { error, final } = apiError(status, text, t)
    if (final) throw error
    return fallback(error)
  }

  const parsed = HistoricoResponseSchema.safeParse(parseJson(text))
  if (!parsed.success || parsed.data.ticker !== t) {
    return fallback(
      new DataError('RESPOSTA_INVALIDA', {
        ticker: t,
        status,
        detail: `/api/historico ${t}: resposta fora do contrato`,
        cause: parsed.success ? undefined : parsed.error,
      }),
    )
  }
  if (parsed.data.points.length === 0) throw new DataError('SEM_DADOS', { ticker: t, status })

  // Gravação em segundo plano: o cache nunca lança erro e não deve atrasar a resposta
  validated.set(parsed.data, parsed.data)
  void setCached(cacheKey(t), parsed.data)
  return toSeries(parsed.data, false)
}

/** Ibovespa (benchmark e calendário de pregões do app). */
export function fetchBenchmark(opts: FetchOptions = {}): Promise<PriceSeries> {
  return fetchPriceSeries(BENCHMARK_TICKER, opts)
}
