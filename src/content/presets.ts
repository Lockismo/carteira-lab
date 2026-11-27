import { CDI_ASSET, type Asset, type PortfolioItem } from '../types'

/**
 * Carteiras de exemplo exibidas ao abrir o app.
 *
 * São ILUSTRATIVAS (não são recomendação de investimento). Critérios de escolha:
 * ativos líquidos e conhecidos, com pelo menos 5 anos de histórico diário
 * verificado na fonte de dados (checado em 27/11/2026: sem preços congelados nem picos).
 * - IMAB11 foi trocado por KNIP11: no Yahoo, os ETFs de renda fixa (IMAB11, B5P211,
 *   IMBB11, FIXA11) ficam com preço congelado de mar/2022 a out/2025.
 * - XPML11 foi trocado por VISC11: o XPML11 tem um preço corrompido em jan/2026 no Yahoo.
 */

export type PresetId = 'conservadora' | 'moderada' | 'arrojada'

export interface Preset {
  id: PresetId
  name: string
  description: string
  items: PortfolioItem[]
}

const a = (ticker: string, name: string, kind: Asset['kind']): Asset => ({ ticker, name, kind })

const BOVA11 = a('BOVA11', 'iShares Ibovespa', 'etf')
const IVVB11 = a('IVVB11', 'iShares S&P 500 (em reais)', 'etf')
const SMAL11 = a('SMAL11', 'iShares Small Cap', 'etf')
const KNIP11 = a('KNIP11', 'Kinea Índices de Preços FII', 'fii')
const KNRI11 = a('KNRI11', 'Kinea Renda Imobiliária FII', 'fii')
const HGLG11 = a('HGLG11', 'Pátria Log FII', 'fii')
const VISC11 = a('VISC11', 'Vinci Shopping Centers FII', 'fii')
const ITUB4 = a('ITUB4', 'Itaú Unibanco PN', 'acao')
const VALE3 = a('VALE3', 'Vale ON', 'acao')
const WEGE3 = a('WEGE3', 'WEG ON', 'acao')
const PETR4 = a('PETR4', 'Petrobras PN', 'acao')

export const PRESETS: Preset[] = [
  {
    id: 'conservadora',
    name: 'Conservadora',
    description: 'Maior parte em renda fixa pós-fixada, com pitadas de inflação, imóveis, exterior e bolsa.',
    items: [
      { asset: CDI_ASSET, weight: 0.6 },
      { asset: KNIP11, weight: 0.15 },
      { asset: IVVB11, weight: 0.1 },
      { asset: KNRI11, weight: 0.1 },
      { asset: BOVA11, weight: 0.05 },
    ],
  },
  {
    id: 'moderada',
    name: 'Moderada',
    description: 'Equilíbrio entre renda fixa e renda variável, diversificada entre bolsa, exterior e FIIs.',
    items: [
      { asset: CDI_ASSET, weight: 0.35 },
      { asset: BOVA11, weight: 0.2 },
      { asset: IVVB11, weight: 0.15 },
      { asset: KNIP11, weight: 0.1 },
      { asset: HGLG11, weight: 0.1 },
      { asset: KNRI11, weight: 0.1 },
    ],
  },
  {
    id: 'arrojada',
    name: 'Arrojada',
    description: '100% renda variável: bolsa brasileira, small caps, exterior, ações individuais e FII.',
    items: [
      { asset: BOVA11, weight: 0.2 },
      { asset: IVVB11, weight: 0.2 },
      { asset: SMAL11, weight: 0.15 },
      { asset: ITUB4, weight: 0.1 },
      { asset: VALE3, weight: 0.1 },
      { asset: WEGE3, weight: 0.1 },
      { asset: PETR4, weight: 0.1 },
      { asset: VISC11, weight: 0.05 },
    ],
  },
]

export const DEFAULT_PRESET_ID: PresetId = 'moderada'
