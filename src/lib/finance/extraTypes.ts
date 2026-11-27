/**
 * Tipos adicionais do motor quantitativo (complementam o contrato de ./types.ts).
 */
import type { ISODate, MonthlyRate, PortfolioItem, PricePoint, RatePoint, RebalanceFrequency } from '../../types'
import type { AlignedData, AlignWarning, FrontierInput, FrontierResult, PortfolioMetrics, SimulationResult } from './types'

/** Janela concreta (datas inclusivas). */
export interface PeriodRange {
  start: ISODate
  end: ISODate
}

export interface AnalysisInput {
  items: PortfolioItem[]
  /** Preços de retorno total por ticker (todos os ativos da carteira, exceto 'CDI') */
  prices: Record<string, PricePoint[]>
  /** Ibovespa: calendário de pregões e benchmark */
  benchmark: PricePoint[]
  cdi: RatePoint[]
  ipca: MonthlyRate[]
  start: ISODate
  end: ISODate
  /** Valor inicial investido (R$) */
  initialValue: number
  rebalance: RebalanceFrequency
}

/** Séries em R$ para o gráfico de evolução; todas começam em initialValue. */
export interface AnalysisSeries {
  dates: ISODate[]
  carteira: number[]
  cdi: number[]
  ibovespa: number[]
  /** initialValue × índice do IPCA; null após o último IPCA publicado */
  ipca: (number | null)[]
}

/** Séries de drawdown (decimal ≤ 0) para o gráfico "underwater". */
export interface AnalysisDrawdown {
  dates: ISODate[]
  carteira: number[]
  ibovespa: number[]
}

/** Matriz de correlação (sem o ativo CDI). NaN = indefinida (exibir "—"). */
export interface CorrelationData {
  tickers: string[]
  matrix: number[][]
}

export interface RebalanceComparisonEntry {
  frequency: RebalanceFrequency
  simulation: SimulationResult
  metrics: PortfolioMetrics
}

export interface AnalysisResult {
  aligned: AlignedData
  simulation: SimulationResult
  metrics: PortfolioMetrics
  series: AnalysisSeries
  drawdown: AnalysisDrawdown
  correlation: CorrelationData
  /** As 4 frequências, na ordem: nenhum, mensal, trimestral, anual */
  rebalanceComparison: RebalanceComparisonEntry[]
  /** Pronto para runFrontier (ver frontierClient.ts) */
  frontierInput: FrontierInput
  warnings: AlignWarning[]
}

/** Mensagem enviada ao Web Worker da fronteira eficiente. */
export interface FrontierWorkerRequest {
  id: number
  input: FrontierInput
}

/** Resposta do Web Worker (sucesso ou erro, correlacionada por id). */
export type FrontierWorkerResponse = { id: number; ok: true; result: FrontierResult } | { id: number; ok: false; error: string }
