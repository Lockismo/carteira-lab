/**
 * Formatação no padrão brasileiro (pt-BR): R$, vírgula decimal, ponto de milhar, %.
 *
 * Todas as funções recebem números "crus" (taxas em decimal: 0,1234 = 12,34%)
 * e devolvem strings prontas para exibir. Valores inválidos (NaN/Infinity/null)
 * viram "—" para nunca mostrar "NaN" na interface.
 *
 * Observação: o Intl separa "R$" do número com um espaço não separável (U+00A0),
 * para o símbolo nunca ficar sozinho no fim de uma linha.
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

/*
 * signDisplay 'negative': mostra o sinal só para números negativos que NÃO arredondam para zero.
 * Com o padrão ('auto'), -0,001 virava "-0,00%" / "-R$ 0,00" — um "menos zero" estranho na tela.
 */

/** R$ 1.234,56 */
export function formatBRL(value: number | null | undefined, fractionDigits = 2): string {
  if (!isValid(value)) return DASH
  return nf({
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
    signDisplay: 'negative',
  }).format(value)
}

/** R$ 1,2 mi / R$ 350 mil — para eixos de gráfico */
export function formatBRLCompact(value: number | null | undefined): string {
  if (!isValid(value)) return DASH
  return nf({ style: 'currency', currency: 'BRL', notation: 'compact', maximumFractionDigits: 1, signDisplay: 'negative' }).format(value)
}

/**
 * 0.1234 → "12,34%". Com `signed`, inclui o sinal: "+12,34%" / "-3,10%" (zero fica sem sinal: "0,00%").
 */
export function formatPercent(value: number | null | undefined, fractionDigits = 2, signed = false): string {
  if (!isValid(value)) return DASH
  return nf({
    style: 'percent',
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
    signDisplay: signed ? 'exceptZero' : 'negative',
  }).format(value)
}

/** 1.2345 → "1,23" */
export function formatNumber(value: number | null | undefined, fractionDigits = 2): string {
  if (!isValid(value)) return DASH
  return nf({ minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits, signDisplay: 'negative' }).format(value)
}

/** 1.12 → "112% do CDI" */
export function formatPercentOfCdi(value: number | null | undefined): string {
  if (!isValid(value)) return DASH
  return `${nf({ maximumFractionDigits: 0, signDisplay: 'negative' }).format(value * 100)}% do CDI`
}

const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** Quebra 'AAAA-MM-DD' em números; rejeita mês/dia fora do intervalo (evita "undefined/2026") */
function splitISO(iso: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  return [year, month, day]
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
 * "1.234,56" → 1234.56 · "12,5" → 12.5 · "12.5" → 12.5 · "0.125" → 0.125 · "R$ 1.000" → 1000 · "" → null
 * Texto que não forma um número válido ("1,2,3", "abc") → null.
 */
export function parseBRNumber(text: string): number | null {
  // Aceita também o sinal de menos tipográfico (−) e o travessão curto (–), comuns ao copiar e colar
  const cleaned = text.replace(/[−–]/g, '-').replace(/[^\d,.-]/g, '')
  if (cleaned === '' || cleaned === '-') return null
  const lastComma = cleaned.lastIndexOf(',')
  const lastDot = cleaned.lastIndexOf('.')
  let normalized: string
  if (lastComma !== -1 && lastDot > lastComma) {
    // Formato americano colado de outro lugar ("1,234.56"): vírgulas são milhar, o ponto é decimal
    normalized = cleaned.replace(/,/g, '')
  } else if (lastComma !== -1) {
    // Padrão brasileiro: vírgula é o separador decimal; pontos são milhar
    normalized = cleaned.replace(/\./g, '').replace(',', '.')
  } else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(cleaned)) {
    // Só pontos, em grupos de 3 após um primeiro grupo de 1 a 3 dígitos: "1.234", "12.345.678" (milhar)
    normalized = cleaned.replace(/\./g, '')
  } else {
    // Ponto digitado como decimal: "12.5", "0.125"
    normalized = cleaned
  }
  const value = Number(normalized)
  return Number.isFinite(value) ? value : null
}
