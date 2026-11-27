/**
 * Formatação no padrão brasileiro (pt-BR): R$, vírgula decimal, ponto de milhar, %.
 *
 * Todas as funções recebem números "crus" (taxas em decimal: 0,1234 = 12,34%)
 * e devolvem strings prontas para exibir. Valores inválidos (NaN/Infinity/null)
 * viram "—" para nunca mostrar "NaN" na interface.
 */

const LOCALE = 'pt-BR'
const DASH = '—'

function isValid(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

// Intl.NumberFormat é caro de criar: guardamos instâncias por configuração.
const cache = new Map<string, Intl.NumberFormat>()
function nf(options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = JSON.stringify(options)
  let f = cache.get(key)
  if (!f) {
    f = new Intl.NumberFormat(LOCALE, options)
    cache.set(key, f)
  }
  return f
}

/** R$ 1.234,56 */
export function formatBRL(value: number | null | undefined, fractionDigits = 2): string {
  if (!isValid(value)) return DASH
  return nf({ style: 'currency', currency: 'BRL', minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits }).format(value)
}

/** R$ 1,2 mi / R$ 350 mil — para eixos de gráfico */
export function formatBRLCompact(value: number | null | undefined): string {
  if (!isValid(value)) return DASH
  return nf({ style: 'currency', currency: 'BRL', notation: 'compact', maximumFractionDigits: 1 }).format(value)
}

/**
 * 0.1234 → "12,34%". Com `signed`, inclui o sinal: "+12,34%" / "−3,10%".
 */
export function formatPercent(value: number | null | undefined, fractionDigits = 2, signed = false): string {
  if (!isValid(value)) return DASH
  return nf({
    style: 'percent',
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
    signDisplay: signed ? 'exceptZero' : 'auto',
  }).format(value)
}

/** 1.2345 → "1,23" */
export function formatNumber(value: number | null | undefined, fractionDigits = 2): string {
  if (!isValid(value)) return DASH
  return nf({ minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits }).format(value)
}

/** 1.12 → "112% do CDI" */
export function formatPercentOfCdi(value: number | null | undefined): string {
  if (!isValid(value)) return DASH
  return `${nf({ maximumFractionDigits: 0 }).format(value * 100)}% do CDI`
}

const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

function splitISO(iso: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!m) return null
  return [Number(m[1]), Number(m[2]), Number(m[3])]
}

/** '2026-11-27' → '27/11/2026' (sem passar por Date, para não sofrer com fuso horário) */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return DASH
  const p = splitISO(iso)
  if (!p) return DASH
  return `${String(p[2]).padStart(2, '0')}/${String(p[1]).padStart(2, '0')}/${p[0]}`
}

/** '2026-11-27' → 'nov/2026' */
export function formatMonthYear(iso: string | null | undefined): string {
  if (!iso) return DASH
  const p = splitISO(iso)
  if (!p) return DASH
  return `${MONTHS_SHORT[p[1] - 1]}/${p[0]}`
}

/** '2026-11-27' → 'nov/26' — rótulos curtos de eixo */
export function formatMonthYearShort(iso: string | null | undefined): string {
  if (!iso) return DASH
  const p = splitISO(iso)
  if (!p) return DASH
  return `${MONTHS_SHORT[p[1] - 1]}/${String(p[0]).slice(2)}`
}

/**
 * Converte texto digitado pelo usuário em número, aceitando o padrão brasileiro.
 * "1.234,56" → 1234.56 · "12,5" → 12.5 · "12.5" → 12.5 · "" → null
 */
export function parseBRNumber(text: string): number | null {
  const cleaned = text.replace(/[^\d,.-]/g, '').trim()
  if (cleaned === '' || cleaned === '-') return null
  let normalized: string
  if (cleaned.includes(',')) {
    // Vírgula é o separador decimal; pontos são milhar
    normalized = cleaned.replace(/\./g, '').replace(',', '.')
  } else {
    // Sem vírgula: "1.234" (milhar) vs "12.5" (decimal digitado com ponto)
    const parts = cleaned.split('.')
    normalized = parts.length > 2 || (parts.length === 2 && parts[1].length === 3) ? parts.join('') : cleaned
  }
  const value = Number(normalized)
  return Number.isFinite(value) ? value : null
}
