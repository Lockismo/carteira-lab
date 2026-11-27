/**
 * Tipos de domínio compartilhados por todo o app.
 *
 * Convenções (valem para o projeto inteiro):
 * - Datas: string ISO 'AAAA-MM-DD' (tipo ISODate).
 * - Taxas, pesos e retornos: SEMPRE em decimal (0,05 = 5%). A conversão para
 *   "%" acontece só na hora de exibir (src/lib/format.ts).
 * - Retornos: SIMPLES (aritméticos), nunca logarítmicos.
 */
export type { ApiErrorBody, ApiErrorCode, DataSource, HistoricoResponse, ISODate, QualityIssue, QualityIssueType } from './api'
import type { DataSource, ISODate, QualityIssue } from './api'

/** Ponto de uma série de preços de retorno total (proventos já reinvestidos). */
export interface PricePoint {
  date: ISODate
  price: number
}

/** Série histórica de um ativo (ou do Ibovespa), já validada e pronta para os cálculos. */
export interface PriceSeries {
  ticker: string
  name: string | null
  currency: string
  source: DataSource
  /** Ordem cronológica crescente, sem datas repetidas */
  points: PricePoint[]
  quality: QualityIssue[]
  /** Momento (ISO 8601) em que os dados foram obtidos da API */
  fetchedAt: string
  /** true quando a API falhou e usamos uma cópia antiga do cache local */
  stale?: boolean
}

/**
 * Taxa diária do CDI em decimal (0,050788% a.d. → 0.00050788).
 * Convenção de mercado: a taxa da data D rende de D até o próximo dia útil (D+1).
 */
export interface RatePoint {
  date: ISODate
  rate: number
}

/** Variação mensal do IPCA em decimal; month = 'AAAA-MM' (mês de referência). */
export interface MonthlyRate {
  month: string
  rate: number
}

export type AssetKind = 'acao' | 'fii' | 'etf' | 'bdr' | 'indice' | 'renda-fixa' | 'outro'

export interface Asset {
  ticker: string
  name: string
  kind: AssetKind
  logoUrl?: string | null
}

/** Ticker reservado do ativo sintético "Renda fixa pós-fixada (100% do CDI)". */
export const CDI_TICKER = 'CDI'

/** Ticker do benchmark (Ibovespa). */
export const BENCHMARK_TICKER = '^BVSP'

/** Ativo sintético de renda fixa pós-fixada que rende 100% do CDI. */
export const CDI_ASSET: Asset = {
  ticker: CDI_TICKER,
  name: 'Renda fixa pós-fixada (100% do CDI)',
  kind: 'renda-fixa',
}

/** Item da carteira: ativo + peso alvo (decimal; a soma dos pesos deve ser 1). */
export interface PortfolioItem {
  asset: Asset
  weight: number
}

export type RebalanceFrequency = 'nenhum' | 'mensal' | 'trimestral' | 'anual'

export type PeriodPresetId = '1a' | '3a' | '5a' | 'personalizado'

/** Janela de análise. Para presets, start/end são calculados a partir da última data disponível. */
export interface PeriodSelection {
  preset: PeriodPresetId
  /** Obrigatório quando preset = 'personalizado' */
  start?: ISODate
  /** Obrigatório quando preset = 'personalizado' */
  end?: ISODate
}
