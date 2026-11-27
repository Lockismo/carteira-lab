import type { AssetKind, RebalanceFrequency } from '../types'

/** Rótulos curtos dos tipos de ativo (badges). */
export const ASSET_KIND_LABEL: Record<AssetKind, string> = {
  acao: 'Ação',
  fii: 'FII',
  etf: 'ETF',
  bdr: 'BDR',
  indice: 'Índice',
  'renda-fixa': 'Renda fixa',
  outro: 'Outro',
}

export const REBALANCE_LABEL: Record<RebalanceFrequency, string> = {
  nenhum: 'Sem rebalanceamento',
  mensal: 'Mensal',
  trimestral: 'Trimestral',
  anual: 'Anual',
}

/** Versão curta, para controles segmentados no celular. */
export const REBALANCE_SHORT_LABEL: Record<RebalanceFrequency, string> = {
  nenhum: 'Nenhum',
  mensal: 'Mensal',
  trimestral: 'Trimestral',
  anual: 'Anual',
}
