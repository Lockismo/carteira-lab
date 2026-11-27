/**
 * Tipos internos da função /api/historico (não fazem parte do contrato HTTP).
 */
import type { DataSource, ISODate, QualityIssue } from '../../src/types/api.js'

/** Provento (dividendo, JCP, rendimento de FII) na data ex, em moeda por cota/ação. */
export interface DividendEvent {
  date: ISODate
  amount: number
}

/**
 * Série bruta, no formato comum aos provedores (Yahoo e brapi), antes da limpeza.
 * Os vetores dates/closes/volumes têm o mesmo tamanho.
 */
export interface RawSeries {
  /** Ticker normalizado pedido pelo usuário (ex.: 'PETR4', '^BVSP') */
  ticker: string
  name: string | null
  currency: string
  source: DataSource
  /**
   * true para índices (^BVSP). Num índice, barra sem preço = feriado que a fonte
   * listou (a B3 calcula o índice em todo pregão), e não uma lacuna a preencher.
   */
  isIndex: boolean
  /**
   * true quando `closes` já é preço de retorno total (brapi adjustedClose):
   * nesse caso os proventos NÃO são somados de novo.
   */
  closesAreTotalReturn: boolean
  dates: ISODate[]
  /** Fechamento ajustado por desdobramentos; null = sem preço na fonte */
  closes: (number | null)[]
  volumes: (number | null)[]
  dividends: DividendEvent[]
  /** Problemas já detectados pelo provedor (ex.: preço ajustado ausente na brapi) */
  issues: QualityIssue[]
}

/**
 * - nao-encontrado: a fonte não conhece o ticker (→ 404 TICKER_NAO_ENCONTRADO)
 * - sem-dados: o ticker existe, mas não há preços no período (→ 404 SEM_DADOS)
 * - indisponivel: rede, tempo esgotado, 429, 5xx ou recusa do plano (→ 502 FONTE_INDISPONIVEL)
 * - configuracao: credencial ausente/inválida (→ 500 CONFIGURACAO)
 * - resposta-invalida: JSON fora do formato esperado (→ 502 FONTE_INDISPONIVEL)
 */
export type ProviderErrorKind = 'nao-encontrado' | 'sem-dados' | 'indisponivel' | 'configuracao' | 'resposta-invalida'

/**
 * Falha ao consultar o provedor de preços. `userMessage` (opcional) é uma
 * mensagem em português mais específica que a padrão do código de erro.
 */
export class ProviderError extends Error {
  readonly kind: ProviderErrorKind
  readonly status: number | undefined
  readonly userMessage: string | undefined

  constructor(kind: ProviderErrorKind, detail: string, options: { status?: number; userMessage?: string; cause?: unknown } = {}) {
    super(detail, { cause: options.cause })
    this.name = 'ProviderError'
    this.kind = kind
    this.status = options.status
    this.userMessage = options.userMessage
  }
}
