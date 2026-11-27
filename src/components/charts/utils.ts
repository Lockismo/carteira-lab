/**
 * Utilitários puros dos gráficos: redução de pontos (downsampling), escalas e
 * marcas de eixo "redondas", marcas de data e pequenos helpers.
 * Sem React aqui — tudo testável em src/components/charts/utils.test.ts.
 */

/** Junta classes CSS ignorando valores falsos */
export function cx(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ')
}

/** 'AAAA-MM-DD' → milissegundos UTC (meia-noite). Sem Date.parse: não sofre com fuso horário. NaN se inválida. */
export function isoToTime(iso: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!m) return Number.NaN
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
}

/** Número finito? (descarta null, undefined, NaN e ±Infinity) */
export function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

// ---------------------------------------------------------------------------
// Downsampling determinístico (mín./máx. por balde)
// ---------------------------------------------------------------------------

export type ValueAccessor<T> = (d: T) => number | null | undefined

/**
 * Reduz uma série longa para caber na largura do gráfico SEM perder o formato.
 *
 * Método "mín./máx. por balde": os pontos internos são divididos em baldes
 * contíguos e, em cada balde, mantemos o ponto de menor e o de maior valor de
 * CADA série. Assim:
 * - o primeiro e o último ponto sempre ficam (o gráfico começa e termina certo);
 * - todo extremo local relevante sobrevive — em especial o MÍNIMO verdadeiro
 *   de cada série (essencial no drawdown: o fundo não pode "subir" ao reduzir);
 * - o resultado é determinístico (sem aleatoriedade; empates ficam com o 1º índice).
 *
 * @param maxPoints orçamento aproximado de pontos no resultado (para todas as séries juntas)
 * @param keepIndices índices que devem ser mantidos de qualquer jeito (ex.: data do fundo do drawdown)
 */
export function downsampleMinMax<T>(
  data: readonly T[],
  accessors: readonly ValueAccessor<T>[],
  maxPoints: number,
  keepIndices: readonly number[] = [],
): T[] {
  const n = data.length
  const budget = Math.floor(maxPoints)
  if (n <= 2 || !Number.isFinite(budget) || n <= budget) return data.slice()

  const series = Math.max(1, accessors.length)
  // Cada balde gera até 2 pontos por série; reservamos 2 para o primeiro/último
  const buckets = Math.max(1, Math.floor((Math.max(budget, 4) - 2) / (2 * series)))
  const keep = new Uint8Array(n)
  keep[0] = 1
  keep[n - 1] = 1
  for (const i of keepIndices) if (Number.isInteger(i) && i >= 0 && i < n) keep[i] = 1

  const interior = n - 2
  for (let b = 0; b < buckets; b++) {
    const from = 1 + Math.floor((b * interior) / buckets)
    const to = 1 + Math.floor(((b + 1) * interior) / buckets) // exclusivo
    if (to <= from) continue
    for (const get of accessors) {
      let minI = -1
      let maxI = -1
      let minV = Number.POSITIVE_INFINITY
      let maxV = Number.NEGATIVE_INFINITY
      for (let i = from; i < to; i++) {
        const v = get(data[i])
        if (!isFiniteNumber(v)) continue
        if (v < minV) {
          minV = v
          minI = i
        }
        if (v > maxV) {
          maxV = v
          maxI = i
        }
      }
      if (minI >= 0) keep[minI] = 1
      if (maxI >= 0) keep[maxI] = 1
    }
  }

  const out: T[] = []
  for (let i = 0; i < n; i++) if (keep[i]) out.push(data[i])
  return out
}

// ---------------------------------------------------------------------------
// Escala linear com marcas "redondas"
// ---------------------------------------------------------------------------

export interface NiceScale {
  min: number
  max: number
  step: number
  ticks: number[]
}

/** Passo "bonito" (1, 2, 2,5 ou 5 × 10^k) próximo de `raw` */
function niceStep(raw: number): number {
  const exp = Math.floor(Math.log10(raw))
  const base = 10 ** exp
  const f = raw / base
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10
  return nice * base
}

/**
 * Domínio e marcas de eixo arredondados que cobrem [min, max] com no máximo
 * ~maxTicks marcas. Trata dados degenerados (min = max, valores inválidos).
 */
export function niceTicks(min: number, max: number, maxTicks = 5): NiceScale {
  let lo = Number.isFinite(min) ? min : 0
  let hi = Number.isFinite(max) ? max : 1
  if (lo > hi) [lo, hi] = [hi, lo]
  if (hi - lo < 1e-12) {
    // Série constante: abre uma janela em volta do valor (±10% ou ±1 se for zero)
    const pad = Math.abs(lo) > 1e-12 ? Math.abs(lo) * 0.1 : 1
    lo -= pad
    hi += pad
  }
  const count = Math.max(2, Math.floor(maxTicks))
  let step = niceStep((hi - lo) / (count - 1))
  let nMin = Math.floor(lo / step + 1e-9) * step
  let nMax = Math.ceil(hi / step - 1e-9) * step
  // Garante o limite de marcas (o arredondamento pode criar uma a mais)
  while (Math.round((nMax - nMin) / step) + 1 > count) {
    step = niceStep(step * 1.5)
    nMin = Math.floor(lo / step + 1e-9) * step
    nMax = Math.ceil(hi / step - 1e-9) * step
  }
  const decimals = Math.max(0, -Math.floor(Math.log10(step)) + 2)
  const ticks: number[] = []
  const total = Math.round((nMax - nMin) / step)
  for (let i = 0; i <= total && i <= 50; i++) ticks.push(Number((nMin + i * step).toFixed(decimals)))
  return { min: ticks[0], max: ticks[ticks.length - 1], step, ticks }
}

// ---------------------------------------------------------------------------
// Marcas do eixo de datas
// ---------------------------------------------------------------------------

export interface TimeTicks {
  /** Valores de x (ms UTC) onde desenhar marcas */
  ticks: number[]
  /** 'month' → rótulo "jan/24"; 'day' → "15/03" (janelas curtas) */
  unit: 'month' | 'day'
}

const MONTH_STEPS = [1, 2, 3, 6, 12, 24, 36, 60, 120]
const DAY_MS = 86_400_000

/**
 * Escolhe as marcas do eixo X de uma série diária: o 1º pregão de cada mês,
 * de 1 em 1, 2 em 2, 3 em 3 (trimestres), 6, 12 meses… — o menor passo que
 * caiba em `maxTicks` (calculado a partir da largura disponível).
 * Janelas curtas (< ~2,5 meses) usam marcas por dia.
 */
export function timeTicks(isoDates: readonly string[], maxTicks: number): TimeTicks {
  const n = isoDates.length
  const limit = Math.max(1, Math.floor(maxTicks))
  if (n === 0) return { ticks: [], unit: 'month' }
  const times = isoDates.map(isoToTime)
  const spanDays = (times[n - 1] - times[0]) / DAY_MS

  if (!(spanDays >= 75)) {
    // Janela curta: marcas igualmente espaçadas entre o primeiro e o último pregão
    const count = Math.min(limit, n)
    const ticks: number[] = []
    for (let k = 0; k < count; k++) {
      const i = count === 1 ? 0 : Math.round((k * (n - 1)) / (count - 1))
      if (ticks[ticks.length - 1] !== times[i]) ticks.push(times[i])
    }
    return { ticks: ticks.filter(Number.isFinite), unit: 'day' }
  }

  // Inícios de mês presentes nos dados (o 1º ponto só conta se cair na 1ª semana do mês)
  const starts: { time: number; key: number }[] = []
  let prevKey = Number.NaN
  for (let i = 0; i < n; i++) {
    const iso = isoDates[i]
    const key = Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1
    if (key !== prevKey && Number.isFinite(times[i])) {
      if (i > 0 || Number(iso.slice(8, 10)) <= 7) starts.push({ time: times[i], key })
    }
    prevKey = key
  }
  for (const step of MONTH_STEPS) {
    const picked = starts.filter((s) => s.key % step === 0)
    if (picked.length <= limit && picked.length > 0) return { ticks: picked.map((s) => s.time), unit: 'month' }
  }
  return { ticks: [times[0]], unit: 'month' }
}

// ---------------------------------------------------------------------------
// Outros helpers
// ---------------------------------------------------------------------------

/** Percentil (p ∈ [0, 1]) de um array JÁ ORDENADO, com interpolação linear */
export function quantileSorted(sorted: ArrayLike<number>, p: number): number {
  const n = sorted.length
  if (n === 0) return Number.NaN
  const pos = Math.min(1, Math.max(0, p)) * (n - 1)
  const i = Math.floor(pos)
  const j = Math.min(n - 1, i + 1)
  return sorted[i] + (sorted[j] - sorted[i]) * (pos - i)
}

/** Largura aproximada de um texto (px) — suficiente para evitar colisões de rótulos */
export function approxTextWidth(text: string, fontSize: number): number {
  return text.length * fontSize * 0.6
}

/** Caminho SVG de uma estrela de 5 pontas centrada em (0, 0) */
export function starPath(outer: number, inner: number): string {
  const pts: string[] = []
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    pts.push(`${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`)
  }
  return `M${pts.join(' L')} Z`
}

/** Escala linear simples: domínio → faixa de pixels */
export function linearScale(d0: number, d1: number, r0: number, r1: number): (v: number) => number {
  const span = d1 - d0
  if (!Number.isFinite(span) || Math.abs(span) < 1e-15) return () => (r0 + r1) / 2
  const k = (r1 - r0) / span
  return (v: number) => r0 + (v - d0) * k
}
