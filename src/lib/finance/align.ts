/**
 * Alinhamento das séries ao calendário de pregões da B3.
 *
 * Regras (verificadas com dados reais):
 * 1. Calendário mestre = datas do Ibovespa (benchmark). Um "intervalo" i vai do
 *    fechamento de dates[i] ao fechamento de dates[i+1].
 * 2. Preço de cada ativo numa data mestre = último preço conhecido NAQUELA data ou
 *    antes dela. Se o ativo não tem preço exatamente na data, repetimos o último
 *    (retorno zero no dia) e avisamos ('precos-preenchidos'). Datas do ativo fora do
 *    calendário mestre não viram pregões novos (só servem como "último preço conhecido").
 * 3. CDI (série 12 do SGS/BCB): a taxa da data D rende de D até o próximo dia útil.
 *    A B3 NÃO abre em 24/12 nem no último dia útil do ano (e, até 2021, em feriados
 *    paulistanos: 25/01, 09/07, 20/11), mas o CDI rende nesses dias. Por isso o CDI
 *    do intervalo i compõe TODAS as taxas d com dates[i] ≤ d < dates[i+1]:
 *        CDI_i = Π (1 + taxa_d) − 1
 *    Descartar esses dias "só do CDI" subestimaria o CDI em ~2 dias por ano.
 * 4. O BCB publica o CDI com ~1 dia de atraso: pregões após a última taxa conhecida
 *    usam a última taxa (aviso 'cdi-incompleto').
 * 5. Janela efetiva: começa no primeiro pregão ≥ início pedido em que TODOS os ativos
 *    (e o CDI) já têm dado; termina no último pregão ≤ fim pedido, aceitando repetir o
 *    último preço de um ativo por até 5 pregões no fim — além disso, o fim é antecipado.
 */
import type { ISODate, PeriodPresetId, PricePoint, RatePoint } from '../../types'
import { BENCHMARK_TICKER, CDI_TICKER } from '../../types'
import { formatDate, formatPercent } from '../format'
import { addYears, compareISODate, diffDays, isValidISODate } from './dates'
import type { PeriodRange } from './extraTypes'
import type { AlignedData, AlignInput, AlignWarning } from './types'

/** Pregões no fim da janela em que aceitamos repetir o último preço de um ativo. */
export const MAX_TRAILING_FILL_DAYS = 5

/**
 * Tolerância (dias corridos) entre o início pedido e o primeiro pregão do Ibovespa
 * disponível antes de avisarmos que o histórico do próprio benchmark é mais curto.
 * Cobre fins de semana e feriados prolongados (ex.: Carnaval).
 */
const BENCHMARK_START_TOLERANCE_DAYS = 7

interface CleanSeries {
  dates: ISODate[]
  values: number[]
}

/** Remove pontos inválidos (data malformada, preço não finito ou ≤ 0), ordena e remove datas repetidas (fica o último). */
function cleanPrices(points: readonly PricePoint[] | undefined): CleanSeries {
  if (!points) return { dates: [], values: [] }
  const valid = points.filter((p) => isValidISODate(p.date) && Number.isFinite(p.price) && p.price > 0)
  return sortAndDedupe(valid.map((p) => ({ date: p.date, value: p.price })))
}

/** Idem para o CDI: taxa finita e > −100%. */
function cleanRates(points: readonly RatePoint[] | undefined): CleanSeries {
  if (!points) return { dates: [], values: [] }
  const valid = points.filter((p) => isValidISODate(p.date) && Number.isFinite(p.rate) && p.rate > -1)
  return sortAndDedupe(valid.map((p) => ({ date: p.date, value: p.rate })))
}

function sortAndDedupe(items: { date: ISODate; value: number }[]): CleanSeries {
  // sort estável: em datas repetidas, preserva a ordem original e ficamos com a última ocorrência
  const sorted = items.slice().sort((a, b) => compareISODate(a.date, b.date))
  const dates: ISODate[] = []
  const values: number[] = []
  for (const it of sorted) {
    if (dates.length > 0 && dates[dates.length - 1] === it.date) {
      values[values.length - 1] = it.value
    } else {
      dates.push(it.date)
      values.push(it.value)
    }
  }
  return { dates, values }
}

/** Primeiro índice com arr[i] ≥ x (arr ordenado). */
function lowerBound(arr: readonly ISODate[], x: ISODate): number {
  let lo = 0
  let hi = arr.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (arr[mid] < x) lo = mid + 1
    else hi = mid
  }
  return lo
}

/** Primeiro índice com arr[i] > x (arr ordenado). */
function upperBound(arr: readonly ISODate[], x: ISODate): number {
  let lo = 0
  let hi = arr.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (arr[mid] <= x) lo = mid + 1
    else hi = mid
  }
  return lo
}

/** "de BOVA11" / "do CDI" / "do Ibovespa" — para as mensagens em português. */
function ofTicker(ticker: string): string {
  if (ticker === CDI_TICKER) return 'do CDI'
  if (ticker === BENCHMARK_TICKER) return 'do Ibovespa'
  return `de ${ticker}`
}

function plural(n: number, singular: string, pluralForm: string): string {
  return n === 1 ? singular : pluralForm
}

export function alignSeries(input: AlignInput): AlignedData {
  const { tickers, start, end } = input
  if (!isValidISODate(start) || !isValidISODate(end)) {
    throw new Error('Período inválido: as datas precisam estar no formato AAAA-MM-DD.')
  }
  if (start > end) throw new Error('A data inicial precisa ser anterior à data final.')
  if (tickers.length === 0) throw new Error('A carteira precisa ter pelo menos um ativo.')
  const seen = new Set<string>()
  for (const t of tickers) {
    if (seen.has(t)) throw new Error(`O ativo ${t} aparece mais de uma vez na carteira.`)
    seen.add(t)
  }

  const master = cleanPrices(input.benchmark)
  if (master.dates.length === 0) throw new Error('Não há dados do Ibovespa para montar o calendário de pregões.')
  const cdi = cleanRates(input.cdi)
  if (cdi.dates.length === 0) throw new Error('Não há dados do CDI.')

  // Séries de preço por ticker (null = ativo sintético CDI)
  const series: (CleanSeries | null)[] = tickers.map((t) => {
    if (t === CDI_TICKER) return null
    const raw = input.prices[t] ?? (t === BENCHMARK_TICKER ? input.benchmark : undefined)
    const s = cleanPrices(raw)
    if (s.dates.length === 0) throw new Error(`Não há preços disponíveis para ${t}.`)
    return s
  })

  const md = master.dates
  const naturalStartIdx = lowerBound(md, start)
  const naturalEndIdx = upperBound(md, end) - 1
  if (naturalStartIdx > naturalEndIdx) {
    throw new Error(`Não há pregões entre ${formatDate(start)} e ${formatDate(end)}.`)
  }

  const warnings: AlignWarning[] = []

  // ---- Início efetivo: todos os ativos (e o CDI, sempre necessário para Sharpe e "% do CDI") com dado ----
  let limitDate = md[naturalStartIdx]
  let limitTicker: string | null = null
  const requirements: { ticker: string; first: ISODate }[] = [{ ticker: CDI_TICKER, first: cdi.dates[0] }]
  for (let a = 0; a < tickers.length; a++) {
    const s = series[a]
    if (s) requirements.push({ ticker: tickers[a], first: s.dates[0] })
  }
  for (const r of requirements) {
    if (r.first > limitDate) {
      limitDate = r.first
      limitTicker = r.ticker
    }
  }
  const startIdx = lowerBound(md, limitDate)
  if (startIdx > naturalEndIdx) {
    const who = limitTicker ?? CDI_TICKER
    throw new Error(
      `O histórico ${ofTicker(who)} só começa em ${formatDate(limitDate)}, depois do fim do período escolhido (${formatDate(md[naturalEndIdx])}).`,
    )
  }
  if (limitTicker !== null && startIdx > naturalStartIdx) {
    warnings.push({
      type: 'inicio-ajustado',
      ticker: limitTicker,
      message: `O histórico ${ofTicker(limitTicker)} começa em ${formatDate(limitDate)}; por isso, a simulação começa em ${formatDate(md[startIdx])}, e não em ${formatDate(md[naturalStartIdx])}.`,
    })
  } else if (start < md[0] && diffDays(start, md[0]) > BENCHMARK_START_TOLERANCE_DAYS) {
    warnings.push({
      type: 'inicio-ajustado',
      ticker: BENCHMARK_TICKER,
      message: `O histórico disponível do Ibovespa começa em ${formatDate(md[0])}; por isso, a simulação começa nessa data, e não em ${formatDate(start)}.`,
    })
  }

  // ---- Fim efetivo: até 5 pregões de preço repetido no fim; além disso, antecipamos o fim ----
  let endIdx = naturalEndIdx
  let endTicker: string | null = null
  let endTickerLast: ISODate = md[naturalEndIdx]
  for (let a = 0; a < tickers.length; a++) {
    const s = series[a]
    if (!s) continue // CDI: pregões sem taxa usam a última taxa conhecida (ver abaixo)
    const last = s.dates[s.dates.length - 1]
    const lastIdx = upperBound(md, last) - 1 // último pregão com preço real do ativo
    const trailingGap = naturalEndIdx - lastIdx // pregões no fim que precisariam de preço repetido
    if (trailingGap > MAX_TRAILING_FILL_DAYS && lastIdx < endIdx) {
      endIdx = lastIdx
      endTicker = tickers[a]
      endTickerLast = last
    }
  }
  if (endIdx < startIdx) {
    const who = endTicker ?? tickers[0]
    throw new Error(
      `Não há período em comum entre os ativos: os preços ${ofTicker(who)} terminam em ${formatDate(endTickerLast)}, antes de ${formatDate(md[startIdx])}.`,
    )
  }
  if (endTicker !== null) {
    warnings.push({
      type: 'fim-ajustado',
      ticker: endTicker,
      message: `Os preços ${ofTicker(endTicker)} terminam em ${formatDate(endTickerLast)}; por isso, a simulação termina em ${formatDate(md[endIdx])}.`,
    })
  }

  const dates = md.slice(startIdx, endIdx + 1)
  const n = dates.length

  // ---- Ibovespa ----
  const benchmarkReturns = new Array<number>(n - 1)
  for (let i = 0; i < n - 1; i++) {
    benchmarkReturns[i] = master.values[startIdx + i + 1] / master.values[startIdx + i] - 1
  }

  // ---- CDI por intervalo (compondo também os dias sem pregão) ----
  const cdiReturns = new Array<number>(n - 1)
  const lastCdiDate = cdi.dates[cdi.dates.length - 1]
  let missingCount = 0
  let missingAtEndOnly = true
  let lastUsedRate = NaN
  let lastUsedDate: ISODate = cdi.dates[0]
  let j = lowerBound(cdi.dates, dates[0])
  for (let i = 0; i < n - 1; i++) {
    const next = dates[i + 1]
    let growth = 1
    let count = 0
    while (j < cdi.dates.length && cdi.dates[j] < next) {
      growth *= 1 + cdi.values[j]
      count++
      j++
    }
    if (count > 0) {
      cdiReturns[i] = growth - 1
    } else {
      // Sem taxa publicada no intervalo: repetimos a última taxa conhecida (antes de dates[i]).
      // j aponta para a primeira taxa ≥ dates[i+1]; a anterior a ela é a última < dates[i].
      // Sempre existe: o início efetivo exige CDI publicado até dates[0].
      const k = j - 1
      lastUsedRate = cdi.values[k]
      lastUsedDate = cdi.dates[k]
      cdiReturns[i] = lastUsedRate
      missingCount++
      if (dates[i] <= lastCdiDate) missingAtEndOnly = false
    }
  }
  if (missingCount > 0) {
    const rateText = `${formatPercent(lastUsedRate, 4)} ao dia, de ${formatDate(lastUsedDate)}`
    warnings.push({
      type: 'cdi-incompleto',
      ticker: CDI_TICKER,
      message: missingAtEndOnly
        ? `O CDI ${plural(missingCount, 'do último pregão', `dos últimos ${missingCount} pregões`)} ainda não foi publicado pelo Banco Central; usamos a última taxa conhecida (${rateText}).`
        : `Faltam taxas do CDI em ${missingCount} ${plural(missingCount, 'pregão', 'pregões')}; nesses dias usamos a última taxa conhecida.`,
    })
  }

  // ---- Retornos dos ativos ----
  const assetReturns: number[][] = tickers.map((t, a) => {
    const s = series[a]
    if (!s) return cdiReturns.slice() // ativo sintético: rende exatamente o CDI de cada intervalo
    const values = new Array<number>(n)
    let filled = 0
    let p = 0
    for (let i = 0; i < n; i++) {
      const d = dates[i]
      while (p < s.dates.length && s.dates[p] <= d) p++
      // p > 0 é garantido: o início efetivo é ≥ primeira data do ativo
      values[i] = s.values[p - 1]
      if (s.dates[p - 1] !== d) filled++
    }
    if (filled > 0) {
      warnings.push({
        type: 'precos-preenchidos',
        ticker: t,
        message: `${t}: ${filled} ${plural(filled, 'pregão sem preço foi preenchido', 'pregões sem preço foram preenchidos')} com o último preço disponível (retorno zero ${plural(filled, 'nesse dia', 'nesses dias')}).`,
      })
    }
    const r = new Array<number>(n - 1)
    for (let i = 0; i < n - 1; i++) r[i] = values[i + 1] / values[i] - 1
    return r
  })

  return {
    dates,
    tickers: tickers.slice(),
    assetReturns,
    benchmarkReturns,
    cdiReturns,
    effectiveStart: dates[0],
    effectiveEnd: dates[n - 1],
    warnings,
  }
}

const PRESET_YEARS: Record<'1a' | '3a' | '5a', number> = { '1a': 1, '3a': 3, '5a': 5 }

/**
 * Converte a escolha de período em datas concretas.
 * - Presets (1a/3a/5a): fim = último pregão disponível; início = primeiro pregão
 *   ≥ (fim − N anos), no mesmo dia do calendário (29/02 → 28/02).
 * - Personalizado: as datas pedidas são "encaixadas" nos pregões disponíveis
 *   (início → primeiro pregão ≥ início; fim → último pregão ≤ fim).
 * availableDates = calendário de pregões (datas do Ibovespa), em qualquer ordem.
 */
export function resolvePeriod(
  preset: PeriodPresetId,
  availableDates: readonly ISODate[],
  custom?: { start?: ISODate; end?: ISODate },
): PeriodRange {
  const dates = availableDates.filter((d) => isValidISODate(d)).sort(compareISODate)
  if (dates.length === 0) throw new Error('Não há pregões disponíveis para definir o período.')

  if (preset === 'personalizado') {
    const s = custom?.start
    const e = custom?.end
    if (!s || !e || !isValidISODate(s) || !isValidISODate(e)) {
      throw new Error('Informe as datas inicial e final do período personalizado.')
    }
    if (s > e) throw new Error('A data inicial precisa ser anterior à data final.')
    const si = lowerBound(dates, s)
    const ei = upperBound(dates, e) - 1
    if (si > ei) throw new Error(`Não há pregões entre ${formatDate(s)} e ${formatDate(e)}.`)
    return { start: dates[si], end: dates[ei] }
  }

  const years = PRESET_YEARS[preset]
  if (years === undefined) throw new Error(`Período desconhecido: ${String(preset)}.`)
  const endDate = dates[dates.length - 1]
  const target = addYears(endDate, -years)
  return { start: dates[lowerBound(dates, target)], end: endDate }
}
