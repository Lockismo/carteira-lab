/**
 * CDI (série 12) e IPCA (série 433) direto do SGS do Banco Central (fonte oficial).
 *
 * Particularidades do SGS (verificadas ao vivo em 27/11/2026):
 * - Séries diárias aceitam no máximo 10 anos por consulta (HTTP 406) e exigem datas.
 *   Por isso buscamos em BLOCOS DE UM ANO, em paralelo.
 * - "valor" é texto com ponto decimal e em PERCENTUAL ("0.050788" = 0,050788% ao dia).
 * - Janela sem observações → HTTP 404 {"erro":…"Value(s) not found"}: é série VAZIA, não falha.
 * - É lento (5 anos ≈ 2–3 s) e instável: às vezes devolve 502 em HTML ou uma página de
 *   bloqueio (HTTP 200, HTML, sem CORS — no navegador vira TypeError). Fazemos novas
 *   tentativas com espera crescente e validamos que a resposta é uma lista JSON.
 * - Qualquer cabeçalho extra dispara um preflight que o SGS não autoriza: GET simples.
 *
 * Cache por bloco ('v1:sgs:<série>:<ano>'): anos já encerrados (e consultados depois do
 * fechamento) ficam guardados para sempre; o ano corrente vale por 6 h.
 */
import type { ISODate, MonthlyRate, RatePoint } from '../../types'
import { getCached, setCached } from './cache'
import { DataError, isAbortError } from './errors'
import { parseJson, sleep, timedFetch, todayInSaoPaulo } from './http'
import { SgsChunkSchema, SgsNotFoundSchema, SgsResponseSchema } from './schemas'

export const SGS_CDI = 12
export const SGS_IPCA = 433

const SGS_TIMEOUT_MS = 20_000
const RETRY_DELAYS_MS = [1_000, 3_000]
export const CURRENT_YEAR_FRESH_MS = 6 * 60 * 60 * 1000

export interface FetchOptions {
  signal?: AbortSignal
}

type Chunk = [ISODate, number][]

/** 'dd/MM/aaaa' → 'AAAA-MM-DD' (null se inválido). */
export function sgsDateToISO(text: string): ISODate | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim())
  if (!m) return null
  return `${m[3]}-${m[2]}-${m[1]}`
}

/** 'AAAA-MM-DD' → 'dd/MM/aaaa' (formato que o SGS exige na URL). */
export function isoToSgsDate(iso: ISODate): string {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

/** Converte a resposta do SGS em [data ISO, taxa decimal] (percentual ÷ 100). */
export function parseSgs(body: unknown): Chunk | null {
  const parsed = SgsResponseSchema.safeParse(body)
  if (!parsed.success) return null
  const out: Chunk = []
  for (const item of parsed.data) {
    const date = sgsDateToISO(item.data)
    const value = typeof item.valor === 'number' ? item.valor : Number.parseFloat(item.valor)
    // ÷100 gera ruído binário (0,82/100 = 0,008199999…): arredondamos a 12 algarismos
    if (date && Number.isFinite(value)) out.push([date, Number((value / 100).toPrecision(12))])
  }
  return out
}

/** Blocos anuais [início, fim] que cobrem a janela, sem passar de hoje. */
export function yearChunks(start: ISODate, end: ISODate, today: ISODate): { year: number; from: ISODate; to: ISODate }[] {
  const last = end < today ? end : today
  if (last < start) return []
  const y0 = Number(start.slice(0, 4))
  const y1 = Number(last.slice(0, 4))
  const out: { year: number; from: ISODate; to: ISODate }[] = []
  for (let y = y0; y <= y1; y++) {
    const yearEnd = `${y}-12-31`
    out.push({ year: y, from: `${y}-01-01`, to: yearEnd < today ? yearEnd : today })
  }
  return out
}

/**
 * Um bloco é "definitivo" se o ano acabou e ele foi baixado depois da publicação
 * dos últimos dados do ano: o CDI de 31/12 sai no 1º dia útil de janeiro; o IPCA de
 * dezembro, por volta de 10/01 — usamos folgas de 7 e 45 dias.
 */
function isFinalChunk(series: number, year: number, storedAt: number): boolean {
  const graceDays = series === SGS_IPCA ? 45 : 7
  const finalAfter = Date.UTC(year + 1, 0, 1 + graceDays, 3)
  return storedAt >= finalAfter
}

async function fetchChunkOnline(series: number, from: ISODate, to: ISODate, signal?: AbortSignal): Promise<Chunk> {
  const url =
    `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${series}/dados?formato=json` +
    `&dataInicial=${isoToSgsDate(from)}&dataFinal=${isoToSgsDate(to)}`
  let lastError: unknown
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    if (attempt > 0) await sleep(RETRY_DELAYS_MS[attempt - 1], signal)
    try {
      const res = await timedFetch(url, { signal, timeoutMs: SGS_TIMEOUT_MS })
      const body = parseJson(res.text)
      if (res.status === 404 && SgsNotFoundSchema.safeParse(body).success) return [] // janela sem dados
      if (res.ok) {
        const chunk = parseSgs(body)
        if (chunk) return chunk
        lastError = new DataError('BCB_INDISPONIVEL', { detail: `SGS ${series}: resposta não é uma lista JSON` })
        continue // HTML de bloqueio/erro com status 200: tenta de novo
      }
      if (res.status === 400 || res.status === 406) {
        // Pedido malformado (data inválida ou janela grande demais): tentar de novo não resolve
        throw new DataError('BCB_INDISPONIVEL', { status: res.status, detail: `SGS ${series}: HTTP ${res.status}` })
      }
      lastError = new DataError('BCB_INDISPONIVEL', { status: res.status, detail: `SGS ${series}: HTTP ${res.status}` })
    } catch (err) {
      if (isAbortError(err)) throw err
      if (err instanceof DataError && (err.status === 400 || err.status === 406)) throw err
      lastError = err
    }
  }
  throw lastError instanceof DataError
    ? new DataError('BCB_INDISPONIVEL', { detail: lastError.message, cause: lastError })
    : new DataError('BCB_INDISPONIVEL', { cause: lastError })
}

/** Busca (com cache) todos os blocos anuais da janela e devolve a série ordenada e filtrada. */
async function fetchSeries(series: number, start: ISODate, end: ISODate, opts: FetchOptions): Promise<Chunk> {
  const today = todayInSaoPaulo()
  const currentYear = Number(today.slice(0, 4))
  const chunks = yearChunks(start, end, today)

  const results = await Promise.all(
    chunks.map(async ({ year, from, to }): Promise<Chunk> => {
      const key = `sgs:${series}:${year}`
      const entry = await getCached<unknown>(key)
      const cached = entry ? SgsChunkSchema.safeParse(entry.value) : null
      const cachedData = cached?.success ? (cached.data as Chunk) : null
      if (cachedData && entry) {
        const fresh =
          year < currentYear ? isFinalChunk(series, year, entry.storedAt) : Date.now() - entry.storedAt < CURRENT_YEAR_FRESH_MS
        if (fresh) return cachedData
      }
      try {
        const data = await fetchChunkOnline(series, from, to, opts.signal)
        void setCached(key, data)
        return data
      } catch (err) {
        // Falhou agora, mas temos uma cópia (mesmo antiga): melhor que nada
        if (!isAbortError(err) && cachedData) return cachedData
        throw err
      }
    }),
  )

  const byDate = new Map<ISODate, number>()
  for (const chunk of results) for (const [date, value] of chunk) byDate.set(date, value)
  return [...byDate.entries()].filter(([d]) => d >= start && d <= end).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
}

/** CDI diário (taxa decimal ao dia; a taxa da data D rende de D até o próximo dia útil). */
export async function fetchCdiDaily(start: ISODate, end: ISODate, opts: FetchOptions = {}): Promise<RatePoint[]> {
  const data = await fetchSeries(SGS_CDI, start, end, opts)
  return data.map(([date, rate]) => ({ date, rate }))
}

/**
 * IPCA mensal (variação decimal; month = 'AAAA-MM'). O SGS data cada mês no dia 1º, então
 * a janela começa no 1º dia do mês de `start` para não perder o mês inicial.
 */
export async function fetchIpcaMonthly(start: ISODate, end: ISODate, opts: FetchOptions = {}): Promise<MonthlyRate[]> {
  const data = await fetchSeries(SGS_IPCA, `${start.slice(0, 7)}-01`, end, opts)
  return data.map(([date, rate]) => ({ month: date.slice(0, 7), rate }))
}
