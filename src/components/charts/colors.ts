/**
 * Cores e escalas dos gráficos.
 *
 * - Para SVG (Recharts e gráficos próprios) usamos as variáveis CSS --chart-*
 *   de src/styles/charts.css: o navegador troca as cores sozinho no modo escuro.
 * - Para <canvas> e para cores calculadas (mapa de calor), precisamos do valor
 *   hexadecimal em JS. As rampas abaixo ESPELHAM o CSS (um teste garante isso) e
 *   useChartTheme() informa qual tema está ativo.
 *
 * Interpolação feita no espaço OKLab (perceptualmente uniforme): o meio do
 * caminho entre duas cores "parece" o meio do caminho, sem acinzentar.
 */
import { useSyncExternalStore } from 'react'

export type ChartTheme = 'light' | 'dark'

/** Referências às variáveis CSS (uso direto em stroke/fill de SVG ou style) */
export const CHART_VARS = {
  portfolio: 'var(--chart-portfolio)',
  cdi: 'var(--chart-cdi)',
  benchmark: 'var(--chart-benchmark)',
  ipca: 'var(--chart-ipca)',
  rebalNenhum: 'var(--chart-rebal-nenhum)',
  rebalMensal: 'var(--chart-rebal-mensal)',
  rebalTrimestral: 'var(--chart-rebal-trimestral)',
  rebalAnual: 'var(--chart-rebal-anual)',
  user: 'var(--chart-user)',
  maxSharpe: 'var(--chart-max-sharpe)',
  minVariance: 'var(--chart-min-variance)',
  asset: 'var(--chart-asset)',
  grid: 'var(--chart-grid)',
  axis: 'var(--chart-axis)',
  zero: 'var(--chart-zero)',
  crosshair: 'var(--chart-crosshair)',
  drawdownFill: 'var(--chart-drawdown-fill)',
  recoveryFill: 'var(--chart-recovery-fill)',
  catOther: 'var(--chart-cat-other)',
  unallocated: 'var(--chart-unallocated)',
  surface: 'var(--cl-surface)',
  text: 'var(--cl-fg)',
  textMuted: 'var(--cl-fg-muted)',
  textSubtle: 'var(--cl-fg-subtle)',
} as const

/** Quantidade de cores categóricas distintas. Acima disso, o excedente vira "Outros". */
export const CATEGORICAL_COUNT = 10

/** Paleta categórica (alocação), na ordem fixa de atribuição */
export const CATEGORICAL: Record<ChartTheme, readonly string[]> = {
  light: ['#2f5bea', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#3caeb4', '#ec4647', '#6c3678', '#a94e00'],
  dark: ['#6b8cff', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#047396', '#eb6263', '#9e45b1', '#9a5332'],
}

/** Rampa sequencial de um só matiz (nuvem da fronteira: cor = Sharpe). Índice 0 = valor mais baixo. */
export const SEQUENTIAL: Record<ChartTheme, readonly string[]> = {
  light: ['#7bc0bc', '#65a9a6', '#4f9491', '#397f7c', '#226a68', '#015654', '#014140'],
  dark: ['#076963', '#277e78', '#3e948d', '#54aba3', '#69c2ba', '#7fdad1', '#95f2e9'],
}

/** Escala divergente (correlação): índice 0 = −1, índice 3 = 0 (neutro), índice 6 = +1 */
export const DIVERGING: Record<ChartTheme, readonly string[]> = {
  light: ['#0555b7', '#5c8acf', '#a4bde3', '#edf0f4', '#e9b1aa', '#d77268', '#be2323'],
  dark: ['#70adfb', '#567db0', '#3c506b', '#23272c', '#6b3f3c', '#af5b56', '#f97770'],
}

/** Cor neutra para valores ausentes (NaN) e para a fatia "Outros" */
export const NEUTRAL: Record<ChartTheme, string> = { light: '#7b8186', dark: '#727c86' }

/** Tintas de texto usadas sobre preenchimentos coloridos (iguais nos dois temas) */
export const TEXT_ON_DARK = '#ffffff'
export const TEXT_ON_LIGHT = '#0f1729'

/** Variável CSS da i-ésima cor categórica (0 = primeira). Fora do intervalo → cor de "Outros". */
export function categoricalVar(index: number): string {
  if (!Number.isInteger(index) || index < 0 || index >= CATEGORICAL_COUNT) return CHART_VARS.catOther
  return `var(--chart-cat-${index + 1})`
}

// ---------------------------------------------------------------------------
// Conversões de cor (sRGB ↔ OKLab)
// ---------------------------------------------------------------------------

type RGB = [number, number, number]

function parseHex(hex: string): RGB {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  const n = Number.parseInt(full.slice(0, 6), 16)
  if (!Number.isFinite(n) || full.length < 6) return [0, 0, 0]
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function toHex([r, g, b]: RGB): string {
  const c = (x: number) =>
    Math.round(Math.min(255, Math.max(0, x)))
      .toString(16)
      .padStart(2, '0')
  return `#${c(r)}${c(g)}${c(b)}`
}

const srgbToLinear = (c: number) => {
  const x = c / 255
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
}
const linearToSrgb = (x: number) => 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)

function rgbToOklab([r8, g8, b8]: RGB): RGB {
  const r = srgbToLinear(r8)
  const g = srgbToLinear(g8)
  const b = srgbToLinear(b8)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

function oklabToRgb([L, a, b]: RGB): RGB {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    linearToSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    linearToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    linearToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ]
}

/** Mistura duas cores no espaço OKLab (t = 0 → a, t = 1 → b) */
export function mixColors(a: string, b: string, t: number): string {
  const tt = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0))
  const A = rgbToOklab(parseHex(a))
  const B = rgbToOklab(parseHex(b))
  return toHex(oklabToRgb([A[0] + (B[0] - A[0]) * tt, A[1] + (B[1] - A[1]) * tt, A[2] + (B[2] - A[2]) * tt]))
}

/** Cor numa rampa de paradas igualmente espaçadas, para t ∈ [0, 1] (fora disso é limitado) */
export function interpolateStops(stops: readonly string[], t: number): string {
  if (stops.length === 0) return '#000000'
  if (stops.length === 1 || !Number.isFinite(t)) return stops[0]
  const tt = Math.min(1, Math.max(0, t))
  const pos = tt * (stops.length - 1)
  const i = Math.min(stops.length - 2, Math.floor(pos))
  return mixColors(stops[i], stops[i + 1], pos - i)
}

/**
 * Escala sequencial: t ∈ [0, 1] (0 = valor mais baixo). Valores inválidos → cinza neutro.
 * No claro, mais escuro = maior; no escuro, mais claro = maior (contraste com a superfície).
 */
export function sequentialColor(t: number, theme: ChartTheme): string {
  if (!Number.isFinite(t)) return NEUTRAL[theme]
  return interpolateStops(SEQUENTIAL[theme], t)
}

/**
 * Escala divergente para correlação: −1 (azul) … 0 (neutro) … +1 (vermelho).
 * Valores fora de [−1, 1] são limitados; NaN → null (quem chama decide como mostrar "—").
 */
export function divergingColor(value: number, theme: ChartTheme): string | null {
  if (!Number.isFinite(value)) return null
  const v = Math.min(1, Math.max(-1, value))
  return interpolateStops(DIVERGING[theme], (v + 1) / 2)
}

// ---------------------------------------------------------------------------
// Contraste (WCAG 2.x)
// ---------------------------------------------------------------------------

export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map(srgbToLinear)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a)
  const lb = relativeLuminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

/** Escolhe branco ou quase-preto, o que tiver MAIOR contraste sobre o fundo dado */
export function readableTextOn(background: string): string {
  return contrastRatio(TEXT_ON_DARK, background) >= contrastRatio(TEXT_ON_LIGHT, background) ? TEXT_ON_DARK : TEXT_ON_LIGHT
}

// ---------------------------------------------------------------------------
// Tema ativo (classe .dark no <html>, aplicada por src/hooks/useTheme.tsx)
// ---------------------------------------------------------------------------

function readTheme(): ChartTheme {
  if (typeof document === 'undefined') return 'light'
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

function subscribeTheme(onChange: () => void): () => void {
  if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') return () => {}
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  return () => observer.disconnect()
}

/**
 * Tema efetivo dos gráficos. Observa a classe .dark do <html> (a mesma que o
 * ThemeProvider aplica), então funciona com "sistema", "claro" e "escuro" e
 * re-renderiza quando o usuário troca o tema — sem exigir o provider.
 */
export function useChartTheme(): ChartTheme {
  return useSyncExternalStore(subscribeTheme, readTheme, () => 'light')
}
