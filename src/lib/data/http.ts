/**
 * Utilitários de rede do navegador: tempo limite, cancelamento e espera.
 *
 * Distinguimos três situações que o `fetch` mistura:
 * - o CHAMADOR cancelou (ex.: o usuário trocou de carteira) → repassamos o AbortError
 *   intacto, para o React Query ignorar a consulta em silêncio;
 * - o NOSSO tempo limite estourou → DataError TEMPO_ESGOTADO;
 * - falha de rede/CORS (TypeError) → DataError REDE.
 */
import { DataError, isAbortError } from './errors'

/** Erro de cancelamento padrão (o mesmo que o fetch lança). */
export function abortError(signal?: AbortSignal): unknown {
  const reason: unknown = signal?.reason
  if (isAbortError(reason)) return reason
  return new DOMException('A operação foi cancelada.', 'AbortError')
}

export function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw abortError(signal)
}

/** Espera `ms`, mas desiste na hora se o chamador cancelar. */
export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError(signal))
      return
    }
    const onAbort = () => {
      clearTimeout(timer)
      reject(abortError(signal))
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/**
 * Faz a promessa "desistir" quando o chamador cancela, sem interromper o trabalho
 * de fundo (útil quando o resultado é compartilhado e vai para o cache mesmo assim).
 */
export function raceAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise
  if (signal.aborted) return Promise.reject(abortError(signal))
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(abortError(signal))
    signal.addEventListener('abort', onAbort, { once: true })
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort)
        resolve(value)
      },
      (err: unknown) => {
        signal.removeEventListener('abort', onAbort)
        reject(err)
      },
    )
  })
}

/** Resposta já lida por completo (status + texto do corpo). */
export interface FetchedText {
  status: number
  ok: boolean
  headers: Headers
  text: string
}

export interface TimedFetchOptions {
  signal?: AbortSignal
  timeoutMs: number
  ticker?: string
}

/**
 * GET simples (sem cabeçalhos próprios) com tempo limite.
 *
 * Importante para o Banco Central: qualquer cabeçalho extra (Content-Type, Accept,
 * X-*) faria o navegador mandar um "preflight" OPTIONS, que o SGS não autoriza.
 * Por isso NÃO passamos `headers` aqui.
 */
export async function timedFetch(url: string, opts: TimedFetchOptions): Promise<FetchedText> {
  throwIfAborted(opts.signal)
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, opts.timeoutMs)
  const onAbort = () => controller.abort()
  opts.signal?.addEventListener('abort', onAbort, { once: true })

  try {
    const response = await fetch(url, { method: 'GET', signal: controller.signal })
    // O corpo é lido aqui, ainda sob o tempo limite: o SGS às vezes trava no meio da resposta
    const text = await response.text()
    return { status: response.status, ok: response.ok, headers: response.headers, text }
  } catch (err) {
    if (opts.signal?.aborted) throw abortError(opts.signal)
    if (timedOut) {
      throw new DataError('TEMPO_ESGOTADO', { ticker: opts.ticker, detail: `tempo esgotado: ${url}`, cause: err })
    }
    if (isAbortError(err)) throw err
    throw new DataError('REDE', { ticker: opts.ticker, detail: `falha de rede: ${url}`, cause: err })
  } finally {
    clearTimeout(timer)
    opts.signal?.removeEventListener('abort', onAbort)
  }
}

/** Interpreta o corpo como JSON; undefined se não for JSON (ex.: página HTML de erro). */
export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown
  } catch {
    return undefined
  }
}

const SP_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Data de hoje em São Paulo ('AAAA-MM-DD'), independente do fuso do computador. */
export function todayInSaoPaulo(now: Date = new Date()): string {
  let y = ''
  let m = ''
  let d = ''
  for (const part of SP_DATE.formatToParts(now)) {
    if (part.type === 'year') y = part.value
    else if (part.type === 'month') m = part.value
    else if (part.type === 'day') d = part.value
  }
  return `${y}-${m}-${d}`
}
