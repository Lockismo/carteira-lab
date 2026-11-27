/**
 * Orquestra a análise completa da carteira (tudo o que a página do simulador exibe),
 * de forma pura e síncrona. A única exceção é a fronteira eficiente: aqui só montamos
 * a entrada (frontierInput); a interface a calcula com runFrontier (Web Worker).
 */
import { BENCHMARK_TICKER, CDI_TICKER } from '../../types'
import { alignSeries } from './align'
import type { AnalysisInput, AnalysisResult, RebalanceComparisonEntry } from './extraTypes'
import { buildFrontierInput } from './frontier'
import { buildIpcaIndex, computeMetrics, drawdownSeries, wealthFromReturns } from './metrics'
import { formatWeightSum, REBALANCE_FREQUENCIES, simulatePortfolio, WEIGHT_SUM_TOLERANCE } from './portfolio'
import { correlationMatrix } from './stats'
import type { SimulationResult } from './types'

/** Mínimo de intervalos (pregões) para as estatísticas fazerem sentido (~1 mês). */
export const MIN_INTERVALS = 20

function validate(input: AnalysisInput): void {
  const { items } = input
  if (items.length === 0) throw new Error('Adicione pelo menos um ativo à carteira.')
  const seen = new Set<string>()
  let sum = 0
  for (const item of items) {
    const t = item.asset.ticker
    if (seen.has(t)) throw new Error(`O ativo ${t} aparece mais de uma vez na carteira.`)
    seen.add(t)
    if (!Number.isFinite(item.weight) || item.weight < 0) throw new Error(`O peso de ${t} é inválido.`)
    sum += item.weight
  }
  if (Math.abs(sum - 1) > WEIGHT_SUM_TOLERANCE) {
    throw new Error(`Os pesos da carteira somam ${formatWeightSum(sum)}; ajuste para que somem exatamente 100%.`)
  }
  if (!Number.isFinite(input.initialValue) || input.initialValue <= 0) {
    throw new Error('O valor inicial precisa ser maior que zero.')
  }
  for (const item of items) {
    const t = item.asset.ticker
    if (t === CDI_TICKER) continue
    // O próprio Ibovespa como ativo usa a série do benchmark (mesma regra de alignSeries)
    const points = input.prices[t] ?? (t === BENCHMARK_TICKER ? input.benchmark : undefined)
    if (!points || !points.some((p) => Number.isFinite(p.price) && p.price > 0)) {
      throw new Error(`Não há dados de preço para ${t}. Verifique o ticker ou tente novamente mais tarde.`)
    }
  }
  if (input.benchmark.length === 0) throw new Error('Não foi possível carregar o Ibovespa (benchmark).')
  if (input.cdi.length === 0) throw new Error('Não foi possível carregar a série do CDI.')
}

export function runAnalysis(input: AnalysisInput): AnalysisResult {
  validate(input)
  const tickers = input.items.map((it) => it.asset.ticker)
  const weights = input.items.map((it) => it.weight)

  const aligned = alignSeries({
    tickers,
    prices: input.prices,
    benchmark: input.benchmark,
    cdi: input.cdi,
    start: input.start,
    end: input.end,
  })
  const intervals = aligned.dates.length - 1
  if (intervals < MIN_INTERVALS) {
    throw new Error(
      `O período em comum entre os ativos tem só ${intervals} ${intervals === 1 ? 'pregão' : 'pregões'} (mínimo: ${MIN_INTERVALS}). Escolha um período maior ou ativos com mais histórico.`,
    )
  }

  const simulate = (rebalance: AnalysisInput['rebalance']): SimulationResult =>
    simulatePortfolio({ assetReturns: aligned.assetReturns, weights, dates: aligned.dates, initialValue: input.initialValue, rebalance })
  const metricsOf = (sim: SimulationResult) =>
    computeMetrics({ sim, cdiReturns: aligned.cdiReturns, benchmarkReturns: aligned.benchmarkReturns, ipca: input.ipca })

  const simulation = simulate(input.rebalance)
  const metrics = metricsOf(simulation)

  // Comparação das 4 frequências de rebalanceamento (reaproveita a simulação escolhida)
  const rebalanceComparison: RebalanceComparisonEntry[] = REBALANCE_FREQUENCIES.map((frequency) => {
    if (frequency === input.rebalance) return { frequency, simulation, metrics }
    const sim = simulate(frequency)
    return { frequency, simulation: sim, metrics: metricsOf(sim) }
  })

  const v0 = input.initialValue
  const ibovWealth = wealthFromReturns(aligned.benchmarkReturns, v0)
  const ipcaIndex = buildIpcaIndex(aligned.dates, input.ipca)

  // Correlação SEM o ativo CDI: seus retornos diários quase não variam (mudam só
  // quando o Copom altera a Selic), então a correlação com ações seria dominada por
  // ruído e não diria nada sobre diversificação. Ele continua na fronteira eficiente.
  const corrIdx: number[] = []
  aligned.tickers.forEach((t, a) => {
    if (t !== CDI_TICKER) corrIdx.push(a)
  })
  const correlation = {
    tickers: corrIdx.map((a) => aligned.tickers[a]),
    matrix: correlationMatrix(corrIdx.map((a) => aligned.assetReturns[a])),
  }

  // Pesos normalizados (soma exatamente 1) para a fronteira, como na simulação
  const wsum = weights.reduce((s, w) => s + w, 0)

  return {
    aligned,
    simulation,
    metrics,
    series: {
      dates: aligned.dates,
      carteira: simulation.wealth,
      cdi: wealthFromReturns(aligned.cdiReturns, v0),
      ibovespa: ibovWealth,
      ipca: ipcaIndex.map((x) => (x === null ? null : v0 * x)),
    },
    drawdown: {
      dates: aligned.dates,
      carteira: drawdownSeries(simulation.wealth),
      ibovespa: drawdownSeries(ibovWealth),
    },
    correlation,
    rebalanceComparison,
    frontierInput: buildFrontierInput(
      aligned,
      weights.map((w) => w / wsum),
    ),
    warnings: aligned.warnings,
  }
}
