/**
 * Utilitários HTTP da função: respostas JSON com cache e chamadas às fontes.
 */
import type { ApiErrorBody, ApiErrorCode } from '../../src/types/api.js'

/**
 * 200: o navegador sempre revalida (max-age=0), mas a CDN da Vercel guarda por 12 h
 * e pode servir a cópia antiga por mais 24 h enquanto busca a nova em segundo plano.
 * Preço diário muda uma vez por dia, então isso poupa o Yahoo (que bloqueia excesso).
 */
export const CACHE_OK = 'public, max-age=0, s-maxage=43200, stale-while-revalidate=86400'
/** 404: ticker inexistente muda raramente; 1 h na CDN evita martelar a fonte. */
export const CACHE_NOT_FOUND = 'public, max-age=0, s-maxage=3600'
/** Erros transitórios (5xx) e respostas a pedidos inválidos nunca são guardados. */
export const CACHE_NONE = 'no-store'

/** Yahoo responde 429 para User-Agents de robôs: usamos o de um navegador comum. */
export const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

/** Tempo máximo por chamada à fonte; com 1 nova tentativa fica abaixo do limite de 30 s da função. */
export const UPSTREAM_TIMEOUT_MS = 12_000

interface ResponseOptions {
  /** Pedido HEAD: mesmos cabeçalhos, sem corpo */
  head?: boolean
  headers?: Record<string, string>
}

export function jsonResponse(body: unknown, status: number, cacheControl: string, opts: ResponseOptions = {}): Response {
  const headers = new Headers({
    'content-type': 'application/json; charset=utf-8',
    'cache-control': cacheControl,
    ...opts.headers,
  })
  return new Response(opts.head ? null : JSON.stringify(body), { status, headers })
}

export function errorResponse(status: number, code: ApiErrorCode, message: string, opts: ResponseOptions = {}): Response {
  const body: ApiErrorBody = { error: { code, message } }
  return jsonResponse(body, status, status === 404 ? CACHE_NOT_FOUND : CACHE_NONE, opts)
}

/** GET numa fonte externa com tempo limite (o sinal também interrompe a leitura do corpo). */
export function fetchUpstream(url: string, headers: Record<string, string>): Promise<Response> {
  return fetch(url, {
    method: 'GET',
    headers,
    redirect: 'follow',
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  })
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Lê o corpo como JSON; devolve undefined se não for JSON válido. */
export async function readJson(response: Response): Promise<unknown> {
  const text = await response.text()
  try {
    return JSON.parse(text) as unknown
  } catch {
    return undefined
  }
}
