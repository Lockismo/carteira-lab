/**
 * Pipeline de qualidade dos dados brutos (funções puras, sem rede).
 *
 * Ordem (cada etapa registra QualityIssue com mensagem em português):
 *   0. prepareBars        — ordena, remove datas repetidas (fica a última) e a barra parcial de hoje
 *   1. fillGaps           — pregão sem preço → repete o último preço válido ('lacuna-preenchida')
 *   2. repairSpikes       — pico absurdo que volta ao normal → último preço válido ('pico-corrigido')
 *   3. detectStaleRuns    — preço idêntico + volume zero por muitos pregões ('dados-congelados'; só avisa)
 *   4. filterDividends    — provento implausível é descartado ('provento-descartado')
 *   5. flagExtremeMoves   — variação diária enorme que sobrou ('movimento-extremo'; só avisa)
 *
 * Motivação: o Yahoo Finance (fonte não oficial) tem erros reais, como o XPML11 a
 * R$ 1,07 por três pregões em jan/2026 e ETFs de renda fixa congelados por anos.
 * Movimentos reais (ex.: SMAL11 −28% em 26/10/2026) precisam ser preservados.
 */
import type { ISODate, QualityIssue, QualityIssueType } from '../../src/types/api.js'
import { formatDateBR, saoPauloNow } from './dates.js'
import type { DividendEvent, RawSeries } from './types.js'

// ---------------------------------------------------------------------------
// Limites (calibrados com dados reais do Yahoo; ver justificativas)
// ---------------------------------------------------------------------------

/**
 * Antes das 19:00 de Brasília a barra de hoje é parcial (o pregão regular fecha
 * às 17:00/18:00 e o after-market logo depois). Uma folga de 1 h evita usar um
 * "fechamento" que ainda é cotação intradiária.
 */
export const PARTIAL_BAR_CUTOFF_HOUR = 19

/** Salto mínimo (em módulo) para suspeitar de pico: 20% num dia é raríssimo para ativos líquidos. */
export const SPIKE_MIN_JUMP = 0.2

/** O preço precisa voltar ao patamar anterior em até 5 pregões (erros da fonte costumam durar 1–3 dias). */
export const SPIKE_MAX_DAYS = 5

/** "Voltar ao patamar" = ficar a ±5% do último preço válido antes do salto. */
export const SPIKE_REVERT_TOLERANCE = 0.05

/**
 * Além de grande e de se reverter, o salto precisa ser ABSURDO para a volatilidade
 * recente do próprio ativo: |ln(P_t/P_t−1)| > 10 × desvio-padrão dos retornos
 * logarítmicos dos 20 pregões anteriores.
 *
 * Sem esta condição a regra apagaria crises reais que se revertem rápido. Testado
 * no histórico do Yahoo: ITUB4 13/10/2008 (+23%), PETR4 12 e 13/03/2020 (−20%/+22%),
 * VALE3 13/03/2020 (+21%) e WEGE3 16/03/2020 (−21%) seriam "corrigidos" por engano
 * (todos ficam abaixo de 4,5 σ). Os erros verdadeiros ficam muito acima: XPML11
 * 14/01/2026 ≈ 970 σ e IMAB11 24/10/2025 = ∞ (série congelada, σ = 0).
 */
export const SPIKE_MIN_SIGMAS = 10
export const SPIKE_VOL_WINDOW = 20
/** Com menos de 5 retornos anteriores não dá para estimar σ: vale só a regra de reversão. */
export const SPIKE_MIN_HISTORY = 5

/**
 * 10 pregões seguidos (≈ 2 semanas) com preço idêntico e volume zero indicam que a
 * fonte parou de atualizar. Exigimos preço idêntico porque o ^BVSP tem dias com
 * volume zero que são normais (o índice continua variando).
 */
export const STALE_MIN_DAYS = 10

/**
 * Um único provento acima de 25% do preço da véspera é implausível para os ativos
 * do app (FIIs pagam ~1% ao mês; dividendos extraordinários de ações raramente
 * passam de 15%) e quase sempre é erro de escala da fonte.
 */
export const DIVIDEND_MAX_FRACTION = 0.25

/** Variação diária (com proventos) acima de 25% em módulo é sinalizada para o usuário conferir. */
export const EXTREME_MOVE = 0.25

// ---------------------------------------------------------------------------
// Tipos
// ---------------------------------------------------------------------------

export interface Bars {
  dates: ISODate[]
  closes: (number | null)[]
  volumes: (number | null)[]
}

export interface FilledBars {
  dates: ISODate[]
  closes: number[]
  volumes: (number | null)[]
  /** true = preço repetido por falta de cotação */
  filled: boolean[]
  issues: QualityIssue[]
}

export interface CleanSeries {
  dates: ISODate[]
  /** Fechamentos limpos (ajustados por desdobramentos; na brapi, já de retorno total) */
  closes: number[]
  /** Soma dos proventos válidos cuja data ex cai em cada pregão (0 quando não há) */
  dividends: number[]
  issues: QualityIssue[]
}

// ---------------------------------------------------------------------------
// Formatação das mensagens (pt-BR). A função não importa código de src/.
// ---------------------------------------------------------------------------

const priceFmt2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const priceFmt4 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 })
const pctFmt = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero',
})
const intFmt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })

function fmtPrice(value: number): string {
  // Preços muito baixos (ex.: WEGE3 em 2000, R$ 0,1479) perderiam informação com 2 casas
  return Math.abs(value) < 1 ? priceFmt4.format(value) : priceFmt2.format(value)
}

function fmtPeriod(start: ISODate, end: ISODate): string {
  return start === end ? `em ${formatDateBR(start)}` : `de ${formatDateBR(start)} a ${formatDateBR(end)}`
}

function issue(type: QualityIssueType, start: ISODate, end: ISODate, message: string): QualityIssue {
  return { type, start, end, message }
}

function isValidPrice(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

function isZeroVolume(volume: number | null | undefined): boolean {
  return volume === null || volume === undefined || volume === 0
}

// ---------------------------------------------------------------------------
// 0. Preparação
// ---------------------------------------------------------------------------

/**
 * Ordena por data, remove datas repetidas (mantém a ÚLTIMA ocorrência), troca preços
 * inválidos (≤ 0, NaN) por null e descarta a barra de hoje se ainda for parcial
 * (antes das 19:00 em São Paulo). Barras com data futura também são descartadas.
 */
export function prepareBars(bars: Bars, now: Date): Bars {
  const { date: today, hour } = saoPauloNow(now)
  const order = bars.dates.map((_, i) => i)
  // Ordenação estável: empate de data mantém a ordem original (a última fica por último)
  order.sort((a, b) => (bars.dates[a] < bars.dates[b] ? -1 : bars.dates[a] > bars.dates[b] ? 1 : a - b))

  const out: Bars = { dates: [], closes: [], volumes: [] }
  for (const i of order) {
    const date = bars.dates[i]
    if (date > today || (date === today && hour < PARTIAL_BAR_CUTOFF_HOUR)) continue
    const close = isValidPrice(bars.closes[i]) ? (bars.closes[i] as number) : null
    const rawVolume = bars.volumes[i]
    const volume = typeof rawVolume === 'number' && Number.isFinite(rawVolume) && rawVolume >= 0 ? rawVolume : null
    const last = out.dates.length - 1
    if (last >= 0 && out.dates[last] === date) {
      out.closes[last] = close
      out.volumes[last] = volume
    } else {
      out.dates.push(date)
      out.closes.push(close)
      out.volumes.push(volume)
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// 1. Lacunas
// ---------------------------------------------------------------------------

/**
 * Pregão sem preço → repete o último preço válido (retorno zero no dia) e agrupa
 * dias consecutivos num único aviso. Barras sem preço antes da primeira cotação
 * são descartadas (o histórico ainda não começou).
 *
 * Em índices (`dropEmpty`), a barra sem preço é um FERIADO listado pela fonte (no
 * ^BVSP, as 87 barras vazias desde 2000 são todas feriados da B3) e é removida:
 * preenchê-la criaria pregões falsos no calendário mestre do app.
 */
export function fillGaps(bars: Bars, opts: { dropEmpty: boolean }): FilledBars {
  const out: FilledBars = { dates: [], closes: [], volumes: [], filled: [], issues: [] }
  let lastValid: number | null = null
  for (let i = 0; i < bars.dates.length; i++) {
    const close = bars.closes[i]
    if (close !== null) {
      lastValid = close
      out.dates.push(bars.dates[i])
      out.closes.push(close)
      out.volumes.push(bars.volumes[i])
      out.filled.push(false)
    } else if (lastValid !== null && !opts.dropEmpty) {
      out.dates.push(bars.dates[i])
      out.closes.push(lastValid)
      out.volumes.push(null)
      out.filled.push(true)
    }
  }

  // Agrupa dias preenchidos consecutivos
  let i = 0
  while (i < out.filled.length) {
    if (!out.filled[i]) {
      i++
      continue
    }
    let j = i
    while (j + 1 < out.filled.length && out.filled[j + 1]) j++
    const days = j - i + 1
    const start = out.dates[i]
    const end = out.dates[j]
    out.issues.push(
      issue(
        'lacuna-preenchida',
        start,
        end,
        days === 1
          ? `Sem cotação na fonte em ${formatDateBR(start)}: repetimos o último preço válido (retorno zero no dia).`
          : `Sem cotação na fonte ${fmtPeriod(start, end)} (${days} pregões): repetimos o último preço válido (retorno zero nesses dias).`,
      ),
    )
    i = j + 1
  }
  return out
}

// ---------------------------------------------------------------------------
// 2. Picos que se revertem
// ---------------------------------------------------------------------------

/** O salto em t é absurdo para a volatilidade recente? (ver SPIKE_MIN_SIGMAS) */
function isAbnormalJump(closes: number[], t: number): boolean {
  const from = Math.max(1, t - SPIKE_VOL_WINDOW)
  const count = t - from
  if (count < SPIKE_MIN_HISTORY) return true
  let sum = 0
  for (let j = from; j < t; j++) sum += Math.log(closes[j] / closes[j - 1])
  const mean = sum / count
  let sq = 0
  for (let j = from; j < t; j++) sq += (Math.log(closes[j] / closes[j - 1]) - mean) ** 2
  const sigma = Math.sqrt(sq / (count - 1))
  const jump = Math.abs(Math.log(closes[t] / closes[t - 1]))
  return sigma === 0 || jump > SPIKE_MIN_SIGMAS * sigma
}

/**
 * Se |P_t/P_t−1 − 1| > 20%, o salto é absurdo para a volatilidade recente e em até
 * 5 pregões o preço volta a ±5% de P_t−1, os preços de t até a véspera da volta
 * são trocados por P_t−1 (o último preço válido).
 */
export function repairSpikes(
  dates: ISODate[],
  closesIn: number[],
): { closes: number[]; repaired: boolean[]; issues: QualityIssue[] } {
  const closes = closesIn.slice()
  const n = closes.length
  const repaired = new Array<boolean>(n).fill(false)
  const issues: QualityIssue[] = []

  let t = 1
  while (t < n) {
    const ref = closes[t - 1]
    const jump = closes[t] / ref - 1
    if (Math.abs(jump) > SPIKE_MIN_JUMP && isAbnormalJump(closes, t)) {
      let revert = -1
      const last = Math.min(t + SPIKE_MAX_DAYS, n - 1)
      for (let k = t + 1; k <= last; k++) {
        if (Math.abs(closes[k] / ref - 1) <= SPIKE_REVERT_TOLERANCE) {
          revert = k
          break
        }
      }
      if (revert > 0) {
        const badPrice = closes[t]
        const backPrice = closes[revert]
        for (let k = t; k < revert; k++) {
          closes[k] = ref
          repaired[k] = true
        }
        const start = dates[t]
        const end = dates[revert - 1]
        issues.push(
          issue(
            'pico-corrigido',
            start,
            end,
            `Preço fora da curva ${fmtPeriod(start, end)} (de ${fmtPrice(ref)} para ${fmtPrice(badPrice)}, ` +
              `voltando a ${fmtPrice(backPrice)} em ${formatDateBR(dates[revert])}). ` +
              'Tratado como erro da fonte: usamos o último preço válido.',
          ),
        )
        t = revert + 1
        continue
      }
    }
    t++
  }
  return { closes, repaired, issues }
}

// ---------------------------------------------------------------------------
// 3. Dados congelados
// ---------------------------------------------------------------------------

/**
 * Sequências de ≥ 10 pregões com o MESMO preço e volume zero/ausente. Não dá para
 * recuperar o preço real, então só avisamos. Sequências formadas apenas por dias
 * preenchidos (lacunas) já foram avisadas na etapa 1 e são ignoradas aqui.
 */
export function detectStaleRuns(
  dates: ISODate[],
  closes: number[],
  volumes: (number | null)[],
  filled: boolean[],
): QualityIssue[] {
  const issues: QualityIssue[] = []
  let i = 0
  while (i < dates.length) {
    if (!isZeroVolume(volumes[i])) {
      i++
      continue
    }
    let j = i
    while (j + 1 < dates.length && isZeroVolume(volumes[j + 1]) && closes[j + 1] === closes[i]) j++
    const days = j - i + 1
    let onlyFilled = true
    for (let k = i; k <= j && onlyFilled; k++) onlyFilled = filled[k]
    if (days >= STALE_MIN_DAYS && !onlyFilled) {
      issues.push(
        issue(
          'dados-congelados',
          dates[i],
          dates[j],
          `Preço congelado na fonte ${fmtPeriod(dates[i], dates[j])}: ${intFmt.format(days)} pregões seguidos ` +
            `com o mesmo valor (${fmtPrice(closes[i])}) e sem negócios registrados. Nesse período o retorno ` +
            'aparece como zero e pode não refletir o mercado.',
        ),
      )
    }
    i = j + 1
  }
  return issues
}

// ---------------------------------------------------------------------------
// 4. Proventos
// ---------------------------------------------------------------------------

/** Primeiro índice com dates[idx] ≥ date (busca binária); dates.length se não houver. */
function lowerBound(dates: ISODate[], date: ISODate): number {
  let lo = 0
  let hi = dates.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (dates[mid] < date) lo = mid + 1
    else hi = mid
  }
  return lo
}

/**
 * Associa cada provento ao pregão da data ex. Provento datado em dia sem pregão
 * (fim de semana/feriado) vai para o PRÓXIMO pregão, que é quando o preço reflete
 * a data ex. Proventos depois do último pregão ficam de fora (entram quando a
 * barra existir).
 */
export function attachDividends(dates: ISODate[], dividends: DividendEvent[]): number[][] {
  const perDay: number[][] = dates.map(() => [])
  for (const d of dividends) {
    if (!(Number.isFinite(d.amount) && d.amount > 0)) continue
    const idx = lowerBound(dates, d.date)
    if (idx < dates.length) perDay[idx].push(d.amount)
  }
  return perDay
}

/**
 * Descarta proventos individuais > 25% do preço da véspera e soma os demais por pregão.
 * Provento no primeiro pregão da série não tem véspera e não entra em nenhum retorno.
 */
export function filterDividends(
  dates: ISODate[],
  closes: number[],
  perDay: number[][],
): { amounts: number[]; issues: QualityIssue[] } {
  const amounts = new Array<number>(dates.length).fill(0)
  const issues: QualityIssue[] = []
  for (let t = 1; t < dates.length; t++) {
    for (const amount of perDay[t]) {
      const fraction = amount / closes[t - 1]
      if (fraction > DIVIDEND_MAX_FRACTION) {
        issues.push(
          issue(
            'provento-descartado',
            dates[t],
            dates[t],
            `Provento de ${fmtPrice(amount)} em ${formatDateBR(dates[t])} ignorado: equivale a ` +
              `${pctFmt.format(fraction).replace('+', '')} do preço do ativo, valor implausível (provável erro da fonte).`,
          ),
        )
      } else {
        amounts[t] += amount
      }
    }
  }
  return { amounts, issues }
}

// ---------------------------------------------------------------------------
// 5. Movimentos extremos
// ---------------------------------------------------------------------------

/** Sinaliza |r_t| > 25% (r_t com proventos) que não foram corrigidos como pico. */
export function flagExtremeMoves(
  dates: ISODate[],
  closes: number[],
  dividends: number[],
  repaired: boolean[],
): QualityIssue[] {
  const issues: QualityIssue[] = []
  for (let t = 1; t < dates.length; t++) {
    if (repaired[t]) continue
    const r = (closes[t] + dividends[t]) / closes[t - 1] - 1
    if (Math.abs(r) > EXTREME_MOVE) {
      issues.push(
        issue(
          'movimento-extremo',
          dates[t],
          dates[t],
          `Variação de ${pctFmt.format(r)} em ${formatDateBR(dates[t])}. Mantivemos o dado por ser compatível ` +
            'com um movimento real de mercado (não é um pico isolado que se desfaz), mas vale conferir.',
        ),
      )
    }
  }
  return issues
}

// ---------------------------------------------------------------------------
// Orquestração
// ---------------------------------------------------------------------------

const TYPE_ORDER: QualityIssueType[] = [
  'lacuna-preenchida',
  'pico-corrigido',
  'dados-congelados',
  'provento-descartado',
  'movimento-extremo',
]

/** Ordem cronológica (e, no mesmo dia, pela ordem do pipeline). */
export function sortIssues(issues: QualityIssue[]): QualityIssue[] {
  return issues
    .slice()
    .sort((a, b) =>
      a.start !== b.start ? (a.start < b.start ? -1 : 1) : TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type),
    )
}

/** Aplica o pipeline completo a uma série bruta. */
export function cleanSeries(raw: RawSeries, now: Date): CleanSeries {
  const bars = prepareBars(raw, now)
  const gaps = fillGaps(bars, { dropEmpty: raw.isIndex })
  const spikes = repairSpikes(gaps.dates, gaps.closes)
  const stale = detectStaleRuns(gaps.dates, spikes.closes, gaps.volumes, gaps.filled)

  let dividends = new Array<number>(gaps.dates.length).fill(0)
  let dividendIssues: QualityIssue[] = []
  // Na brapi o preço ajustado já embute os proventos: somá-los de novo contaria em dobro
  if (!raw.closesAreTotalReturn) {
    const filtered = filterDividends(gaps.dates, spikes.closes, attachDividends(gaps.dates, raw.dividends))
    dividends = filtered.amounts
    dividendIssues = filtered.issues
  }

  const extreme = flagExtremeMoves(gaps.dates, spikes.closes, dividends, spikes.repaired)
  return {
    dates: gaps.dates,
    closes: spikes.closes,
    dividends,
    issues: sortIssues([...raw.issues, ...gaps.issues, ...spikes.issues, ...stale, ...dividendIssues, ...extreme]),
  }
}
