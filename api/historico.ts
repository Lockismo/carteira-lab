/**
 * Vercel Function: GET /api/historico?ticker=PETR4
 *
 * Devolve o histórico diário de RETORNO TOTAL de um ativo da B3 (ou do Ibovespa),
 * já limpo pelo pipeline de qualidade (api/_lib/quality.ts), num formato compacto.
 *
 * Por que existe uma função (e não chamamos a fonte direto do navegador)?
 * - O Yahoo Finance não libera CORS para o navegador.
 * - Se a fonte for a brapi, o token precisa ficar no servidor (termos de uso).
 * - A CDN da Vercel guarda a resposta por 12 h: menos chamadas à fonte e respostas rápidas.
 *
 * Não é um proxy aberto: só aceita tickers no formato da B3, monta a URL da fonte
 * com parâmetros fixos e devolve apenas [data, preço].
 */
import type { HistoricoResponse } from '../src/types/api.js'
import { fetchBrapiSeries } from './_lib/brapi.js'
import { CACHE_OK, errorResponse, jsonResponse } from './_lib/http.js'
import { cleanSeries } from './_lib/quality.js'
import { toPoints, totalReturnIndex } from './_lib/totalReturn.js'
import { ProviderError, type RawSeries } from './_lib/types.js'
import { normalizeTicker } from './_lib/validate.js'
import { fetchYahooSeries } from './_lib/yahoo.js'

/** Busca na fonte configurada (padrão: Yahoo). Exportada para testes. */
export async function loadRawSeries(ticker: string, now: Date): Promise<RawSeries> {
  const provider = (process.env.PRICE_PROVIDER ?? 'yahoo').trim().toLowerCase()
  if (provider === 'brapi') return fetchBrapiSeries(ticker, process.env.BRAPI_TOKEN?.trim() || undefined)
  return fetchYahooSeries(ticker, now)
}

/** Monta a resposta de sucesso a partir da série bruta. Exportada para testes. */
export function buildResponse(raw: RawSeries, now: Date): HistoricoResponse | null {
  const clean = cleanSeries(raw, now)
  if (clean.dates.length < 2) return null
  // Na brapi o preço já é de retorno total; no Yahoo somamos os proventos aqui
  const prices = raw.closesAreTotalReturn ? clean.closes : totalReturnIndex(clean.closes, clean.dividends)
  return {
    ticker: raw.ticker,
    name: raw.name,
    currency: raw.currency,
    source: raw.source,
    points: toPoints(clean.dates, prices),
    quality: clean.issues,
    generatedAt: now.toISOString(),
  }
}

export async function handle(request: Request, now = new Date()): Promise<Response> {
  const head = request.method === 'HEAD'
  if (request.method !== 'GET' && !head) {
    return errorResponse(405, 'METODO_NAO_PERMITIDO', 'Use GET para consultar o histórico.', { headers: { allow: 'GET, HEAD' } })
  }

  const raw = new URL(request.url).searchParams.get('ticker')
  const ticker = normalizeTicker(raw)
  if (!ticker) {
    return errorResponse(400, 'TICKER_INVALIDO', 'Ticker inválido. Use o código da B3, como PETR4, BOVA11 ou HGLG11.', { head })
  }

  try {
    const series = await loadRawSeries(ticker, now)
    const body = buildResponse(series, now)
    if (!body) {
      return errorResponse(404, 'SEM_DADOS', `Não há preços suficientes para ${ticker} na fonte de dados.`, { head })
    }
    return jsonResponse(body, 200, CACHE_OK, { head })
  } catch (err) {
    if (err instanceof ProviderError) {
      // Log sem dados sensíveis (o token nunca entra nas mensagens)
      console.error(`[historico] ${ticker}: ${err.kind} — ${err.message}`)
      switch (err.kind) {
        case 'nao-encontrado':
          return errorResponse(404, 'TICKER_NAO_ENCONTRADO', `Não encontramos o ativo ${ticker} na fonte de dados. Confira o ticker.`, { head })
        case 'sem-dados':
          return errorResponse(404, 'SEM_DADOS', `Não há preços para ${ticker} na fonte de dados.`, { head })
        case 'configuracao':
          return errorResponse(500, 'CONFIGURACAO', err.userMessage ?? 'A fonte de preços não está configurada corretamente.', { head })
        default:
          return errorResponse(
            502,
            'FONTE_INDISPONIVEL',
            err.userMessage ?? 'A fonte de preços está indisponível no momento. Tente novamente em alguns minutos.',
            { head },
          )
      }
    }
    console.error(`[historico] ${ticker}: erro inesperado`, err)
    return errorResponse(500, 'ERRO_INTERNO', 'Erro inesperado ao montar o histórico. Tente novamente.', { head })
  }
}

export default {
  fetch(request: Request): Promise<Response> {
    return handle(request)
  },
}
