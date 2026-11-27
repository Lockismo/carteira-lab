/**
 * Estado da carteira montada pelo usuário (reducer puro + validação + persistência).
 *
 * Pesos são guardados em DECIMAL (0,25 = 25%). A interface converte para % na exibição.
 */
import { DEFAULT_PRESET_ID, PRESETS, type PresetId } from '../content/presets'
import type { Asset, PeriodSelection, PortfolioItem, RebalanceFrequency } from '../types'
import { CDI_TICKER } from '../types'
import { formatPercent } from '../lib/format'

/** Limite de ativos: acima disso o heatmap e a fronteira ficam ilegíveis no celular. */
export const MAX_ASSETS = 15
/** Tolerância para considerar a soma = 100% (0,01 ponto percentual). */
export const WEIGHT_TOLERANCE = 0.0001
export const DEFAULT_INITIAL_VALUE = 10_000
export const MAX_INITIAL_VALUE = 1_000_000_000_000

export interface PortfolioState {
  items: PortfolioItem[]
  period: PeriodSelection
  initialValue: number
  rebalance: RebalanceFrequency
  /** Carteira de exemplo carregada; vira null quando o usuário edita a composição */
  presetId: PresetId | null
}

export type PortfolioAction =
  | { type: 'add'; asset: Asset }
  | { type: 'remove'; ticker: string }
  | { type: 'setWeight'; ticker: string; weight: number }
  | { type: 'loadPreset'; presetId: PresetId }
  | { type: 'equalize' }
  | { type: 'normalize' }
  | { type: 'applyWeights'; weights: Record<string, number> }
  | { type: 'setPeriod'; period: PeriodSelection }
  | { type: 'setInitialValue'; value: number }
  | { type: 'setRebalance'; rebalance: RebalanceFrequency }
  | { type: 'clear' }

function presetItems(presetId: PresetId): PortfolioItem[] {
  const preset = PRESETS.find((p) => p.id === presetId) ?? PRESETS[0]
  return preset.items.map((i) => ({ asset: { ...i.asset }, weight: i.weight }))
}

export function createInitialState(presetId: PresetId = DEFAULT_PRESET_ID): PortfolioState {
  return {
    items: presetItems(presetId),
    period: { preset: '5a' },
    initialValue: DEFAULT_INITIAL_VALUE,
    rebalance: 'nenhum',
    presetId,
  }
}

export function sumWeights(items: PortfolioItem[]): number {
  return items.reduce((acc, i) => acc + i.weight, 0)
}

/** Arredonda para evitar lixo de ponto flutuante (ex.: 0.30000000000000004). */
function clean(x: number, decimals = 6): number {
  const f = 10 ** decimals
  return Math.round(x * f) / f
}

/**
 * Arredonda pesos para um passo (ex.: 0,001 = 0,1 p.p.) garantindo soma EXATA de 1,
 * pelo método do maior resto: arredonda tudo para baixo e distribui as "sobras"
 * para quem teve a maior parte fracionária descartada.
 */
export function roundWeightsToStep(weights: number[], step = 0.001): number[] {
  const total = weights.reduce((a, b) => a + Math.max(0, b), 0)
  if (total <= 0) return weights.map(() => 0)
  const units = Math.round(1 / step)
  const raw = weights.map((w) => (Math.max(0, w) / total) * units)
  const floors = raw.map(Math.floor)
  let remainder = units - floors.reduce((a, b) => a + b, 0)
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac)
  for (const { i } of order) {
    if (remainder <= 0) break
    floors[i] += 1
    remainder -= 1
  }
  return floors.map((u) => clean(u * step))
}

export function portfolioReducer(state: PortfolioState, action: PortfolioAction): PortfolioState {
  switch (action.type) {
    case 'add': {
      const ticker = action.asset.ticker.toUpperCase()
      if (state.items.some((i) => i.asset.ticker === ticker)) return state
      if (state.items.length >= MAX_ASSETS) return state
      // O novo ativo recebe o que falta para 100% (ou 0 se a carteira já estiver completa)
      const remaining = clean(Math.max(0, 1 - sumWeights(state.items)))
      return {
        ...state,
        presetId: null,
        items: [...state.items, { asset: { ...action.asset, ticker }, weight: remaining }],
      }
    }
    case 'remove':
      return { ...state, presetId: null, items: state.items.filter((i) => i.asset.ticker !== action.ticker) }
    case 'setWeight': {
      const weight = clean(Math.min(1, Math.max(0, Number.isFinite(action.weight) ? action.weight : 0)))
      return {
        ...state,
        presetId: null,
        items: state.items.map((i) => (i.asset.ticker === action.ticker ? { ...i, weight } : i)),
      }
    }
    case 'loadPreset':
      return { ...state, items: presetItems(action.presetId), presetId: action.presetId }
    case 'equalize': {
      if (state.items.length === 0) return state
      const w = roundWeightsToStep(state.items.map(() => 1))
      return { ...state, presetId: null, items: state.items.map((i, k) => ({ ...i, weight: w[k] })) }
    }
    case 'normalize': {
      // "Ajustar para 100%": mantém as proporções relativas entre os pesos
      if (sumWeights(state.items) <= 0) return state
      const w = roundWeightsToStep(state.items.map((i) => i.weight))
      return { ...state, presetId: null, items: state.items.map((i, k) => ({ ...i, weight: w[k] })) }
    }
    case 'applyWeights': {
      // Pesos vindos da fronteira eficiente: arredondados a 0,1 p.p. com soma exata de 100%
      const raw = state.items.map((i) => action.weights[i.asset.ticker] ?? 0)
      const w = roundWeightsToStep(raw)
      return { ...state, presetId: null, items: state.items.map((i, k) => ({ ...i, weight: w[k] })) }
    }
    case 'setPeriod':
      return { ...state, period: action.period }
    case 'setInitialValue':
      return { ...state, initialValue: action.value }
    case 'setRebalance':
      return { ...state, rebalance: action.rebalance }
    case 'clear':
      return { ...state, items: [], presetId: null }
  }
}

export interface PortfolioValidation {
  sum: number
  isValid: boolean
  /** Mensagens em português, prontas para exibir */
  errors: string[]
}

export function validatePortfolio(state: PortfolioState): PortfolioValidation {
  const errors: string[] = []
  const sum = sumWeights(state.items)
  if (state.items.length === 0) {
    errors.push('Adicione pelo menos um ativo à carteira.')
  } else if (Math.abs(sum - 1) > WEIGHT_TOLERANCE) {
    errors.push(`A soma dos pesos está em ${formatPercent(sum)}. Ela precisa ser exatamente 100%.`)
  }
  if (state.items.length > 0 && state.items.every((i) => i.weight === 0)) {
    errors.push('Defina o peso de pelo menos um ativo.')
  }
  if (!Number.isFinite(state.initialValue) || state.initialValue <= 0) {
    errors.push('Informe um valor inicial maior que zero.')
  } else if (state.initialValue > MAX_INITIAL_VALUE) {
    errors.push('O valor inicial está acima do limite do simulador.')
  }
  if (state.period.preset === 'personalizado') {
    const { start, end } = state.period
    if (!start || !end) errors.push('Escolha as datas de início e de fim do período personalizado.')
    else if (start >= end) errors.push('A data de início precisa ser anterior à data de fim.')
  }
  return { sum, isValid: errors.length === 0, errors }
}

/** Tickers que precisam de preços da API (o ativo CDI vem do Banco Central). */
export function marketTickers(items: PortfolioItem[]): string[] {
  return items.map((i) => i.asset.ticker).filter((t) => t !== CDI_TICKER)
}

// ---------------------------------------------------------------------------
// Persistência local (só conveniência: lembra a última carteira neste navegador)
// ---------------------------------------------------------------------------

const STORAGE_KEY = 'carteira-lab:carteira:v1'

function isValidStoredState(value: unknown): value is PortfolioState {
  if (!value || typeof value !== 'object') return false
  const s = value as Partial<PortfolioState>
  return (
    Array.isArray(s.items) &&
    s.items.length <= MAX_ASSETS &&
    s.items.every(
      (i) =>
        i &&
        typeof i.weight === 'number' &&
        Number.isFinite(i.weight) &&
        i.asset &&
        typeof i.asset.ticker === 'string' &&
        typeof i.asset.name === 'string' &&
        typeof i.asset.kind === 'string',
    ) &&
    !!s.period &&
    typeof s.period.preset === 'string' &&
    typeof s.initialValue === 'number' &&
    typeof s.rebalance === 'string'
  )
}

export function loadStoredState(): PortfolioState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return isValidStoredState(parsed) ? parsed : null
  } catch {
    return null
  }
}

export function saveStoredState(state: PortfolioState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Sem localStorage (modo privado/bloqueado): a carteira só não será lembrada
  }
}
