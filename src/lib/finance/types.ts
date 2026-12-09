/**
 * Contratos do motor quantitativo (src/lib/finance).
 *
 * Convenções:
 * - Retornos SIMPLES diários, em decimal. Um "intervalo" i vai do fechamento de
 *   dates[i] ao fechamento de dates[i+1]; por isso, para n datas há n-1 retornos.
 * - Ano = 252 dias úteis (TRADING_DAYS_PER_YEAR).
 * - Valores de patrimônio em R$; wealth[0] = valor inicial investido.
 */
import type { ISODate, MonthlyRate, PricePoint, RatePoint, RebalanceFrequency } from '../../types'

export const TRADING_DAYS_PER_YEAR = 252

// ---------------------------------------------------------------------------
// Alinhamento de séries (calendário B3 × CDI)
// ---------------------------------------------------------------------------

export interface AlignInput {
  /** Tickers na ordem desejada; pode incluir CDI_TICKER ('CDI'), que usa a série do CDI como ativo */
  tickers: string[]
  /** Preços de retorno total por ticker (exceto 'CDI') */
  prices: Record<string, PricePoint[]>
  /** Ibovespa: define o calendário de pregões (datas mestre) */
  benchmark: PricePoint[]
  /** CDI diário (taxa da data D rende de D até o próximo dia útil) */
  cdi: RatePoint[]
  /** Janela pedida (inclusiva). A janela efetiva pode começar depois, se algum ativo não tiver histórico */
  start: ISODate
  end: ISODate
}

export type AlignWarningType = 'inicio-ajustado' | 'fim-ajustado' | 'precos-preenchidos' | 'cdi-incompleto'

export interface AlignWarning {
  type: AlignWarningType
  ticker?: string
  /** Mensagem em português, pronta para exibir */
  message: string
}

export interface AlignedData {
  /** Pregões da B3 dentro da janela efetiva (n datas) */
  dates: ISODate[]
  /** Mesma ordem de AlignInput.tickers */
  tickers: string[]
  /** assetReturns[a][i] = retorno do ativo a no intervalo i (n-1 intervalos) */
  assetReturns: number[][]
  /** Retorno do Ibovespa por intervalo (n-1) */
  benchmarkReturns: number[]
  /** Retorno do CDI por intervalo (n-1), compondo TODOS os dias de CDI do intervalo (inclui 24/12 e 31/12) */
  cdiReturns: number[]
  effectiveStart: ISODate
  effectiveEnd: ISODate
  warnings: AlignWarning[]
}

// ---------------------------------------------------------------------------
// Simulação da carteira (com/sem rebalanceamento)
// ---------------------------------------------------------------------------

export interface SimulationInput {
  /** [ativo][intervalo] */
  assetReturns: number[][]
  /** Pesos alvo (decimal, soma 1), mesma ordem de assetReturns */
  weights: number[]
  /** n datas (n-1 intervalos) */
  dates: ISODate[]
  initialValue: number
  rebalance: RebalanceFrequency
}

export interface SimulationResult {
  dates: ISODate[]
  /** Patrimônio em cada data (n valores); wealth[0] = initialValue */
  wealth: number[]
  /** Retorno da carteira por intervalo (n-1) */
  returns: number[]
  /** Datas (fechamento) em que a carteira foi rebalanceada para os pesos alvo */
  rebalanceDates: ISODate[]
  /** Pesos efetivos ao final da janela (mostram a "deriva" sem rebalanceamento) */
  finalWeights: number[]
}

// ---------------------------------------------------------------------------
// Métricas
// ---------------------------------------------------------------------------

export interface DrawdownInfo {
  /** Maior queda do topo ao fundo (decimal ≤ 0; ex.: -0.23 = -23%) */
  maxDrawdown: number
  peakDate: ISODate
  troughDate: ISODate
  /** Primeiro pregão em que o patrimônio voltou ao topo anterior; null = ainda não recuperado */
  recoveryDate: ISODate | null
  /** Pregões do topo ao fundo */
  declineDays: number
  /** Pregões do fundo até a recuperação; null se não recuperou */
  recoveryDays: number | null
}

export interface RealReturnInfo {
  cumulative: number
  annualized: number
  ipcaCumulative: number
  /** Último pregão coberto pelo IPCA publicado (o IPCA sai ~10 dias após o fim do mês) */
  until: ISODate
}

export interface PortfolioMetrics {
  cumulativeReturn: number
  /** Retorno anualizado COMPOSTO (geométrico): (1 + acumulado)^(252 / n) − 1 */
  annualizedReturn: number
  annualizedVolatility: number
  /**
   * Sharpe com médias diárias × 252 (aritmético): (meanAnnualReturn − cdiMeanAnnual) ÷ volatilidade do excesso.
   * null quando a volatilidade do excesso é zero (ex.: carteira 100% CDI)
   */
  sharpe: number | null
  drawdown: DrawdownInfo
  /** null quando a variância do Ibovespa é zero (não deve ocorrer na prática) */
  beta: number | null
  cdiCumulative: number
  /** CDI anualizado COMPOSTO (mesma conta do annualizedReturn) */
  cdiAnnualized: number
  /** Retorno médio da carteira: média diária × 252 (aritmético, base do Sharpe) */
  meanAnnualReturn: number
  /** CDI médio: média diária × 252 (aritmético; a taxa livre de risco do Sharpe e da fronteira) */
  cdiMeanAnnual: number
  /** Retorno acumulado da carteira ÷ retorno acumulado do CDI (ex.: 1.12 = 112% do CDI); null se o CDI acumulado ≤ 0 */
  percentOfCdi: number | null
  benchmarkCumulative: number
  benchmarkAnnualized: number
  /** null quando não há IPCA publicado para a janela */
  realReturn: RealReturnInfo | null
  finalValue: number
  /** Número de intervalos (n-1) */
  tradingDays: number
  /** tradingDays / 252 */
  years: number
}

export interface MetricsInput {
  sim: SimulationResult
  cdiReturns: number[]
  benchmarkReturns: number[]
  /** Opcional: IPCA mensal para o retorno real */
  ipca?: MonthlyRate[]
}

// ---------------------------------------------------------------------------
// Fronteira eficiente (Monte Carlo)
// ---------------------------------------------------------------------------

export interface FrontierInput {
  tickers: string[]
  /** Média dos retornos diários de cada ativo */
  meanDaily: number[]
  /** Matriz de covariância AMOSTRAL dos retornos diários */
  covDaily: number[][]
  /** Média do retorno diário do CDI na janela (taxa livre de risco) */
  riskFreeDaily: number
  /**
   * Opcional, só para exibição: o CDI anualizado COMPOSTO da mesma janela, para a tela da
   * fronteira mostrar as duas convenções lado a lado. Não entra em nenhum cálculo.
   */
  riskFreeCompound?: number
  /** Pesos da carteira do usuário (mesma ordem de tickers) */
  userWeights: number[]
  /** Quantidade de carteiras aleatórias (ex.: 10000) */
  samples: number
  /** Semente do gerador pseudoaleatório (resultado reprodutível) */
  seed: number
}

export interface FrontierPortfolio {
  weights: number[]
  /** Volatilidade anualizada (σ diário × √252) */
  risk: number
  /** Retorno médio histórico anualizado (média diária × 252, aritmético) */
  ret: number
  /** (ret − rf) / risk, com ret e rf em média diária × 252; null se risk = 0 */
  sharpe: number | null
}

export interface FrontierResult {
  tickers: string[]
  /** Nuvem de carteiras simuladas (mesmo comprimento = samples) */
  risk: Float64Array
  ret: Float64Array
  sharpe: Float64Array
  maxSharpe: FrontierPortfolio
  minVariance: FrontierPortfolio
  user: FrontierPortfolio
  /** Cada ativo isolado (100% nele) */
  assets: { ticker: string; risk: number; ret: number }[]
  /** Taxa livre de risco anualizada usada (média diária do CDI × 252) */
  riskFree: number
  /** O mesmo CDI anualizado de forma COMPOSTA (só exibição); null se a entrada não o trouxer */
  riskFreeCompound: number | null
  samples: number
}
