/**
 * Simulação do patrimônio da carteira, com ou sem rebalanceamento periódico.
 *
 * Modelo:
 * - No fechamento de dates[0] o valor inicial é dividido pelos pesos alvo.
 * - A cada intervalo i, o retorno da carteira é a soma dos retornos SIMPLES dos
 *   ativos ponderada pelos pesos vigentes no início do intervalo:
 *       r_p = Σ_a w_a · r_a
 *   Essa identidade é EXATA para retornos simples (com retornos logarítmicos ela
 *   seria só uma aproximação) — por isso o motor usa retornos simples em tudo.
 * - Sem rebalancear, os pesos "derivam" com o desempenho de cada ativo:
 *       w_a ← w_a · (1 + r_a) / (1 + r_p)
 * - Rebalanceamento (mensal / trimestral / anual): no fechamento do ÚLTIMO pregão
 *   de cada período (dates[i] tal que dates[i+1] cai em outro mês/trimestre/ano),
 *   os pesos voltam ao alvo. Sem custos de corretagem nem impostos. Não se
 *   rebalanceia em dates[0] (a carteira já nasce nos pesos alvo) nem na última data.
 */
import type { ISODate, RebalanceFrequency } from '../../types'
import { formatPercent } from '../format'
import { parseISODate } from './dates'
import type { SimulationInput, SimulationResult } from './types'

/** Todas as frequências, na ordem de exibição. */
export const REBALANCE_FREQUENCIES: readonly RebalanceFrequency[] = ['nenhum', 'mensal', 'trimestral', 'anual']

/** Tolerância para a soma dos pesos (pesos digitados em % com casas decimais). */
export const WEIGHT_SUM_TOLERANCE = 1e-6

/** Identificador numérico do período (mês, trimestre ou ano) a que a data pertence. */
function periodKey(date: ISODate, frequency: RebalanceFrequency): number {
  const { year, month } = parseISODate(date)
  switch (frequency) {
    case 'mensal':
      return year * 12 + (month - 1)
    case 'trimestral':
      return year * 4 + Math.floor((month - 1) / 3)
    case 'anual':
      return year
    case 'nenhum':
      return 0
  }
}

/**
 * true quando `date` é o último pregão do período (mês/trimestre/ano), isto é,
 * quando o pregão seguinte (`nextDate`) já pertence a outro período.
 */
export function isPeriodEnd(date: ISODate, nextDate: ISODate, frequency: RebalanceFrequency): boolean {
  if (frequency === 'nenhum') return false
  return periodKey(date, frequency) !== periodKey(nextDate, frequency)
}

/**
 * Soma dos pesos em % para mensagens de erro. Com 2 casas, uma soma como 99,9998%
 * apareceria como "100,00%" (mensagem contraditória); perto de 100% usamos 4 casas.
 */
export function formatWeightSum(sum: number): string {
  return formatPercent(sum, Math.abs(sum - 1) < 1e-4 ? 4 : 2)
}

/** Valida os pesos e devolve uma cópia normalizada (soma exatamente 1). */
export function normalizeWeights(weights: readonly number[]): number[] {
  if (weights.length === 0) throw new Error('A carteira precisa ter pelo menos um ativo.')
  let sum = 0
  for (const w of weights) {
    if (!Number.isFinite(w)) throw new Error('Há um peso inválido na carteira.')
    if (w < 0) throw new Error('Pesos negativos não são permitidos (a simulação não usa venda a descoberto).')
    sum += w
  }
  if (Math.abs(sum - 1) > WEIGHT_SUM_TOLERANCE) {
    throw new Error(`Os pesos da carteira somam ${formatWeightSum(sum)}; a soma precisa ser 100%.`)
  }
  return weights.map((w) => w / sum)
}

export function simulatePortfolio(input: SimulationInput): SimulationResult {
  const { assetReturns, dates, initialValue, rebalance } = input
  const k = assetReturns.length
  const n = dates.length
  if (n < 1) throw new Error('Simulação: é preciso pelo menos uma data.')
  if (input.weights.length !== k) {
    throw new Error(`Simulação: ${input.weights.length} pesos para ${k} ativos.`)
  }
  for (let a = 0; a < k; a++) {
    if (assetReturns[a].length !== n - 1) {
      throw new Error(`Simulação: o ativo ${a + 1} tem ${assetReturns[a].length} retornos; esperado ${n - 1} (n − 1).`)
    }
  }
  if (!Number.isFinite(initialValue) || initialValue <= 0) {
    throw new Error('O valor inicial precisa ser um número maior que zero.')
  }
  const target = normalizeWeights(input.weights)

  const w = target.slice() // pesos vigentes (derivam entre rebalanceamentos)
  const wealth = new Array<number>(n)
  const returns = new Array<number>(n - 1)
  const rebalanceDates: ISODate[] = []
  wealth[0] = initialValue

  for (let i = 0; i < n - 1; i++) {
    // Retorno do intervalo i (fechamento de dates[i] → fechamento de dates[i+1])
    let rp = 0
    for (let a = 0; a < k; a++) rp += w[a] * assetReturns[a][i]
    returns[i] = rp
    wealth[i + 1] = wealth[i] * (1 + rp)

    // Deriva dos pesos: cada ativo cresce (1 + r_a); renormalizamos pela soma
    // para não acumular erro de arredondamento ao longo de milhares de pregões.
    let s = 0
    for (let a = 0; a < k; a++) {
      w[a] *= 1 + assetReturns[a][i]
      s += w[a]
    }
    if (s > 0) {
      for (let a = 0; a < k; a++) w[a] /= s
    } else {
      // Perda total (patrimônio zerado): não há pesos a derivar; mantemos o alvo.
      for (let a = 0; a < k; a++) w[a] = target[a]
    }

    // Rebalanceamento no fechamento de dates[i+1], se for o último pregão do período
    const t = i + 1
    if (t < n - 1 && isPeriodEnd(dates[t], dates[t + 1], rebalance)) {
      for (let a = 0; a < k; a++) w[a] = target[a]
      rebalanceDates.push(dates[t])
    }
  }

  return { dates: dates.slice(), wealth, returns, rebalanceDates, finalWeights: w.slice() }
}
