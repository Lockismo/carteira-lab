/**
 * Erros da camada de dados (navegador).
 *
 * Toda falha de rede, da API de preços ou do Banco Central vira um DataError com
 * um código estável (para a interface decidir o que fazer) e uma mensagem em
 * português pronta para o usuário. Detalhes técnicos ficam só em `message`/`cause`
 * (úteis no console), nunca na tela.
 */

export type DataErrorCode =
  | 'TICKER_INVALIDO'
  | 'TICKER_NAO_ENCONTRADO'
  | 'SEM_DADOS'
  | 'FONTE_INDISPONIVEL'
  | 'BCB_INDISPONIVEL'
  | 'REDE'
  | 'TEMPO_ESGOTADO'
  | 'RESPOSTA_INVALIDA'
  | 'CONFIGURACAO'

/** Falhas transitórias: tentar de novo daqui a pouco pode resolver. */
const RETRYABLE: ReadonlySet<DataErrorCode> = new Set<DataErrorCode>([
  'FONTE_INDISPONIVEL',
  'BCB_INDISPONIVEL',
  'REDE',
  'TEMPO_ESGOTADO',
  'RESPOSTA_INVALIDA',
])

const GENERIC_MESSAGE = 'Ocorreu um erro inesperado. Tente novamente em instantes.'

/** Mensagem padrão (pt-BR) de cada código. */
export function defaultMessage(code: DataErrorCode, ticker?: string): string {
  const asset = ticker ? ticker : 'o ativo'
  switch (code) {
    case 'TICKER_INVALIDO':
      return ticker
        ? `"${ticker}" não é um código válido da B3. Use o formato PETR4, BOVA11 ou HGLG11.`
        : 'Código de ativo inválido. Use o formato PETR4, BOVA11 ou HGLG11.'
    case 'TICKER_NAO_ENCONTRADO':
      return `Não encontramos ${ticker ? `o ativo ${ticker}` : 'o ativo'} na fonte de dados. Confira o ticker.`
    case 'SEM_DADOS':
      return `Não há histórico de preços disponível para ${asset}.`
    case 'FONTE_INDISPONIVEL':
      return 'A fonte de preços está indisponível no momento. Tente novamente em alguns minutos.'
    case 'BCB_INDISPONIVEL':
      return 'O Banco Central (CDI e IPCA) não respondeu. Tente novamente em alguns minutos.'
    case 'REDE':
      return 'Não foi possível conectar. Verifique sua conexão com a internet e tente novamente.'
    case 'TEMPO_ESGOTADO':
      return 'A consulta demorou demais para responder. Tente novamente.'
    case 'RESPOSTA_INVALIDA':
      return 'Recebemos dados num formato inesperado. Tente novamente mais tarde.'
    case 'CONFIGURACAO':
      return 'O serviço de preços não está configurado corretamente. Avise o responsável pelo site.'
  }
}

export interface DataErrorOptions {
  ticker?: string
  /** Mensagem em português mais específica que a padrão (ex.: a enviada pela API) */
  userMessage?: string
  /** Detalhe técnico (para o console) */
  detail?: string
  /** Status HTTP, quando houver */
  status?: number
  cause?: unknown
}

export class DataError extends Error {
  readonly code: DataErrorCode
  readonly ticker?: string
  readonly retryable: boolean
  readonly userMessage: string
  readonly status?: number

  constructor(code: DataErrorCode, options: DataErrorOptions = {}) {
    const userMessage = options.userMessage?.trim() || defaultMessage(code, options.ticker)
    super(options.detail ?? userMessage, { cause: options.cause })
    this.name = 'DataError'
    this.code = code
    this.retryable = RETRYABLE.has(code)
    this.userMessage = userMessage
    if (options.ticker !== undefined) this.ticker = options.ticker
    if (options.status !== undefined) this.status = options.status
  }
}

export function isDataError(err: unknown): err is DataError {
  return err instanceof DataError
}

/** Cancelamento pedido pelo chamador (ex.: o React Query desistiu da consulta). */
export function isAbortError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'name' in err &&
    (err as { name?: unknown }).name === 'AbortError'
  )
}

/** Mensagens típicas de falha de rede do fetch (Chrome, Firefox, Safari, Node). */
const NETWORK_MESSAGE = /failed to fetch|networkerror|network error|load failed|fetch failed|network request failed/i

/**
 * Mensagem em português para QUALQUER erro, sem vazar detalhes técnicos.
 *
 * - DataError → a mensagem dele;
 * - erros de rede/tempo esgotado/cancelamento → texto padrão;
 * - `Error` "puro" (o motor de cálculo lança `new Error('mensagem em português')`)
 *   → a própria mensagem, desde que curta e sem cara de rastreamento de pilha;
 * - qualquer outra coisa (TypeError de programação, ZodError, string…) → genérica.
 */
export function toUserMessage(err: unknown): string {
  if (err instanceof DataError) return err.userMessage
  if (typeof err !== 'object' || err === null) return GENERIC_MESSAGE

  const name = (err as { name?: unknown }).name
  const message = (err as { message?: unknown }).message
  if (name === 'AbortError') return 'A consulta foi cancelada.'
  if (name === 'TimeoutError') return defaultMessage('TEMPO_ESGOTADO')
  if (typeof message !== 'string') return GENERIC_MESSAGE
  if (name === 'TypeError' && NETWORK_MESSAGE.test(message)) return defaultMessage('REDE')

  // Só confiamos no texto de erros criados com `new Error(...)` pelo próprio app
  if (err instanceof Error && err.constructor === Error) {
    const text = message.trim()
    const looksTechnical = text.includes('\n') || /\bat\s+\S+\s*\(|https?:\/\/|\.tsx?:\d+/.test(text)
    if (text.length > 0 && text.length <= 300 && !looksTechnical) return text
  }
  return GENERIC_MESSAGE
}
