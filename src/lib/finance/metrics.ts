/**
 * Métricas de desempenho e risco da carteira.
 *
 * Metodologia (decidida com o usuário — ver também a página "Sobre"):
 * - Retornos SIMPLES diários (nunca logarítmicos); 252 pregões por ano.
 * - Retorno anualizado GEOMÉTRICO (composto): (1 + acumulado)^(252 / nIntervalos) − 1.
 *   É o "Retorno anualizado" e o "CDI … a.a." dos cards.
 * - Média diária × 252 (ARITMÉTICA, sem juros compostos): base do Sharpe e da fronteira.
 *   Por não compor, o CDI fica um pouco ABAIXO do composto (ex.: 12,2% contra 13,0% a.a.).
 * - Volatilidade anualizada: desvio-padrão AMOSTRAL (n − 1) dos retornos diários × √252.
 * - Sharpe: média(r − rf) / desvio amostral(r − rf) × √252, com o excesso calculado
 *   DIA A DIA sobre o CDI do mesmo intervalo (e não "retorno anual − CDI anual").
 * - Drawdown sobre a série de patrimônio: DD_t = W_t / max_{s ≤ t} W_s − 1.
 * - Beta: cov amostral(r_carteira, r_ibov) / var amostral(r_ibov), retornos diários.
 * - IPCA: índice pró-rata por dia CORRIDO (o IPCA é mensal e vale para o calendário civil).
 */
import type { ISODate, MonthlyRate } from '../../types'
import { civilFromDays, daysFromCivil, daysInMonth, lastDayOfMonthKey, toDayNumber } from './dates'
import { mean, sampleCovariance, sampleStd, sampleVariance, ZERO_STD_EPSILON } from './stats'
import type { DrawdownInfo, MetricsInput, PortfolioMetrics, RealReturnInfo } from './types'
import { TRADING_DAYS_PER_YEAR } from './types'

/** Retorno acumulado: Π(1 + r_i) − 1. Sem retornos → 0. */
export function cumulativeReturn(returns: readonly number[]): number {
  let g = 1
  for (let i = 0; i < returns.length; i++) g *= 1 + returns[i]
  return g - 1
}

/**
 * Retorno anualizado geométrico: (1 + acumulado)^(periodsPerYear / n) − 1.
 * n = 0 → NaN. Perda total (acumulado ≤ −100%) → −1.
 */
export function annualizedReturn(returns: readonly number[], periodsPerYear: number = TRADING_DAYS_PER_YEAR): number {
  const n = returns.length
  if (n === 0) return NaN
  const growth = 1 + cumulativeReturn(returns)
  if (!(growth > 0)) return -1
  return Math.pow(growth, periodsPerYear / n) - 1
}

/**
 * Retorno médio anualizado ARITMÉTICO: média dos retornos diários × periodsPerYear.
 * É a convenção do Sharpe (numerador = média do excesso × 252) e da fronteira eficiente.
 * Não compõe os juros, por isso difere do retorno anualizado geométrico. n = 0 → NaN.
 */
export function arithmeticAnnualReturn(returns: readonly number[], periodsPerYear: number = TRADING_DAYS_PER_YEAR): number {
  return mean(returns) * periodsPerYear
}

/** Volatilidade anualizada: desvio-padrão amostral dos retornos × √periodsPerYear. n < 2 → NaN. */
export function annualizedVolatility(returns: readonly number[], periodsPerYear: number = TRADING_DAYS_PER_YEAR): number {
  return sampleStd(returns) * Math.sqrt(periodsPerYear)
}

/**
 * Índice de Sharpe anualizado com excesso diário sobre a taxa livre de risco.
 * rfReturns: um número (taxa constante por período) ou a série de retornos do CDI de
 * cada intervalo (mesmo tamanho de returns).
 * null quando n < 2 ou quando o desvio do excesso é (praticamente) zero — p.ex. uma
 * carteira 100% CDI, cujo excesso é zero todo dia (Sharpe 0/0, indefinido).
 */
export function sharpeRatio(
  returns: readonly number[],
  rfReturns: readonly number[] | number,
  periodsPerYear: number = TRADING_DAYS_PER_YEAR,
): number | null {
  const n = returns.length
  if (typeof rfReturns !== 'number' && rfReturns.length !== n) {
    throw new Error(`Sharpe: a série da taxa livre de risco tem ${rfReturns.length} retornos, e a carteira, ${n}.`)
  }
  if (n < 2) return null
  const excess = new Array<number>(n)
  for (let i = 0; i < n; i++) excess[i] = returns[i] - (typeof rfReturns === 'number' ? rfReturns : rfReturns[i])
  const sd = sampleStd(excess)
  if (!(sd > ZERO_STD_EPSILON)) return null
  return (mean(excess) / sd) * Math.sqrt(periodsPerYear)
}

/** Patrimônio a partir dos retornos: [V0, V0(1+r0), V0(1+r0)(1+r1), …] (n + 1 valores). */
export function wealthFromReturns(returns: readonly number[], initialValue: number): number[] {
  const out = new Array<number>(returns.length + 1)
  let w = initialValue
  out[0] = w
  for (let i = 0; i < returns.length; i++) {
    w *= 1 + returns[i]
    out[i + 1] = w
  }
  return out
}

/** Série de drawdown: DD_t = W_t / max_{s ≤ t} W_s − 1 (sempre ≤ 0). */
export function drawdownSeries(wealth: readonly number[]): number[] {
  const out = new Array<number>(wealth.length)
  let peak = -Infinity
  for (let t = 0; t < wealth.length; t++) {
    if (wealth[t] > peak) peak = wealth[t]
    out[t] = peak > 0 ? wealth[t] / peak - 1 : 0
  }
  return out
}

/**
 * Maior queda do topo ao fundo (max drawdown) e sua duração.
 * - Fundo: data com o menor DD (em empate, a primeira).
 * - Topo: ÚLTIMA data, até o fundo, em que o patrimônio estava no máximo acumulado
 *   (se o topo foi tocado duas vezes, a queda conta a partir da última vez).
 * - Recuperação: primeiro pregão após o fundo com W ≥ patrimônio do topo; null se não houve.
 * - declineDays / recoveryDays contam intervalos (pregões) entre as datas.
 * Sem nenhuma queda: maxDrawdown 0 e topo = fundo = recuperação = dates[0], durações 0.
 */
export function maxDrawdown(wealth: readonly number[], dates: readonly ISODate[]): DrawdownInfo {
  const n = wealth.length
  if (n === 0) throw new Error('Drawdown: a série de patrimônio está vazia.')
  if (dates.length !== n) throw new Error(`Drawdown: ${n} valores de patrimônio para ${dates.length} datas.`)

  let peakValue = wealth[0]
  let peakIdx = 0
  let worst = 0
  let worstPeakIdx = 0
  let troughIdx = 0
  for (let t = 1; t < n; t++) {
    const w = wealth[t]
    if (w >= peakValue) {
      // ">=": um novo topo igual ao anterior "reinicia" a contagem da queda
      peakValue = w
      peakIdx = t
      continue
    }
    const dd = peakValue > 0 ? w / peakValue - 1 : 0
    if (dd < worst) {
      worst = dd
      worstPeakIdx = peakIdx
      troughIdx = t
    }
  }

  if (!(worst < 0)) {
    return { maxDrawdown: 0, peakDate: dates[0], troughDate: dates[0], recoveryDate: dates[0], declineDays: 0, recoveryDays: 0 }
  }

  const peakW = wealth[worstPeakIdx]
  let recoveryIdx = -1
  for (let t = troughIdx + 1; t < n; t++) {
    if (wealth[t] >= peakW) {
      recoveryIdx = t
      break
    }
  }
  return {
    maxDrawdown: worst,
    peakDate: dates[worstPeakIdx],
    troughDate: dates[troughIdx],
    recoveryDate: recoveryIdx >= 0 ? dates[recoveryIdx] : null,
    declineDays: troughIdx - worstPeakIdx,
    recoveryDays: recoveryIdx >= 0 ? recoveryIdx - troughIdx : null,
  }
}

/**
 * Beta em relação ao benchmark: cov amostral(r, b) / var amostral(b).
 * null quando n < 2 ou a variância do benchmark é (praticamente) zero.
 */
export function beta(returns: readonly number[], benchmarkReturns: readonly number[]): number | null {
  if (returns.length !== benchmarkReturns.length) {
    throw new Error(`Beta: ${returns.length} retornos da carteira para ${benchmarkReturns.length} do benchmark.`)
  }
  if (returns.length < 2) return null
  const varB = sampleVariance(benchmarkReturns)
  if (!(Math.sqrt(varB) > ZERO_STD_EPSILON)) return null
  return sampleCovariance(returns, benchmarkReturns) / varB
}

/**
 * Índice de inflação (IPCA) pró-rata por dia corrido, alinhado às datas de pregão.
 *
 * O IPCA é uma variação MENSAL (i_M). Para distribuí-la dentro do mês, cada dia
 * corrido do mês M contribui com o fator (1 + i_M)^(1 / diasNoMês(M)) — assim um
 * mês inteiro compõe exatamente (1 + i_M). O índice na data dates[t] é o produto
 * desses fatores para todos os dias corridos d com dates[0] ≤ d < dates[t]
 * (o intervalo de fechamento a fechamento cobre esses dias). index[0] = 1.
 *
 * null: datas posteriores ao último dia do último mês publicado (o IBGE divulga o
 * IPCA ~10 dias após o fim do mês) ou após um mês ausente na série. Os nulos sempre
 * formam um sufixo da série. IPCA vazio → tudo null.
 */
export function buildIpcaIndex(dates: readonly ISODate[], ipca: readonly MonthlyRate[]): (number | null)[] {
  const out = new Array<number | null>(dates.length).fill(null)
  const rates = new Map<string, number>()
  let lastMonth: string | null = null
  for (const p of ipca) {
    if (!/^\d{4}-\d{2}$/.test(p.month) || !Number.isFinite(p.rate) || p.rate <= -1) continue
    const mm = Number(p.month.slice(5, 7))
    if (mm < 1 || mm > 12) continue
    rates.set(p.month, p.rate)
    if (lastMonth === null || p.month > lastMonth) lastMonth = p.month
  }
  if (dates.length === 0 || lastMonth === null) return out

  const coverageEnd = toDayNumber(lastDayOfMonthKey(lastMonth))
  let index = 1
  let cursor = toDayNumber(dates[0])
  if (cursor > coverageEnd) return out
  out[0] = 1

  for (let t = 1; t < dates.length; t++) {
    const target = toDayNumber(dates[t])
    if (target > coverageEnd) break
    if (target < cursor) throw new Error('IPCA: as datas precisam estar em ordem crescente.')
    let ok = true
    // Percorre o intervalo [cursor, target) em blocos de um mesmo mês civil
    while (cursor < target) {
      const { year, month } = civilFromDays(cursor)
      const key = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`
      const rate = rates.get(key)
      if (rate === undefined) {
        ok = false
        break
      }
      const dim = daysInMonth(year, month)
      const nextMonthStart = daysFromCivil(year, month, dim) + 1
      const segmentEnd = Math.min(target, nextMonthStart)
      index *= Math.pow(1 + rate, (segmentEnd - cursor) / dim)
      cursor = segmentEnd
    }
    if (!ok) break
    out[t] = index
  }
  return out
}

/**
 * Retorno real (descontado o IPCA) até o último pregão coberto pelo IPCA publicado.
 * - until = último pregão da janela com índice de IPCA conhecido;
 * - acumulado real = (1 + R_nominal(until)) / (1 + IPCA(until)) − 1;
 * - anualizado real usa apenas os intervalos até `until`.
 * null quando o IPCA não cobre nenhum intervalo da janela.
 */
export function realReturn(
  dates: readonly ISODate[],
  returns: readonly number[],
  ipca: readonly MonthlyRate[],
  periodsPerYear: number = TRADING_DAYS_PER_YEAR,
): RealReturnInfo | null {
  if (dates.length !== returns.length + 1) {
    throw new Error(`Retorno real: ${dates.length} datas para ${returns.length} retornos (esperado n − 1).`)
  }
  const index = buildIpcaIndex(dates, ipca)
  let u = -1
  for (let t = 0; t < index.length; t++) {
    if (index[t] === null) break
    u = t
  }
  if (u < 1) return null
  const ipcaFactor = index[u] as number
  const nominal = cumulativeReturn(returns.slice(0, u))
  const cumulative = (1 + nominal) / ipcaFactor - 1
  const annualized = 1 + cumulative > 0 ? Math.pow(1 + cumulative, periodsPerYear / u) - 1 : -1
  return { cumulative, annualized, ipcaCumulative: ipcaFactor - 1, until: dates[u] }
}

/** Calcula todas as métricas exibidas nos cards a partir de uma simulação. */
export function computeMetrics(input: MetricsInput): PortfolioMetrics {
  const { sim, cdiReturns, benchmarkReturns, ipca } = input
  const n = sim.returns.length
  if (sim.wealth.length !== n + 1 || sim.dates.length !== n + 1) {
    throw new Error('Métricas: a simulação precisa ter n datas, n valores de patrimônio e n − 1 retornos.')
  }
  if (cdiReturns.length !== n || benchmarkReturns.length !== n) {
    throw new Error('Métricas: CDI, Ibovespa e carteira precisam ter o mesmo número de intervalos.')
  }

  const cumulative = cumulativeReturn(sim.returns)
  const cdiCumulative = cumulativeReturn(cdiReturns)
  return {
    cumulativeReturn: cumulative,
    annualizedReturn: annualizedReturn(sim.returns),
    annualizedVolatility: annualizedVolatility(sim.returns),
    sharpe: sharpeRatio(sim.returns, cdiReturns),
    drawdown: maxDrawdown(sim.wealth, sim.dates),
    beta: beta(sim.returns, benchmarkReturns),
    cdiCumulative,
    cdiAnnualized: annualizedReturn(cdiReturns),
    meanAnnualReturn: arithmeticAnnualReturn(sim.returns),
    cdiMeanAnnual: arithmeticAnnualReturn(cdiReturns),
    // "% do CDI" = razão entre os retornos ACUMULADOS (convenção de mercado em renda fixa)
    percentOfCdi: cdiCumulative > 0 ? cumulative / cdiCumulative : null,
    benchmarkCumulative: cumulativeReturn(benchmarkReturns),
    benchmarkAnnualized: annualizedReturn(benchmarkReturns),
    realReturn: ipca ? realReturn(sim.dates, sim.returns, ipca) : null,
    finalValue: sim.wealth[n],
    tradingDays: n,
    years: n / TRADING_DAYS_PER_YEAR,
  }
}
