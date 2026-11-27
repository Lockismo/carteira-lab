/** "Evolução do patrimônio": carteira vs CDI vs Ibovespa (e inflação, opcional), em R$. */
import { formatBRL } from '../../lib/format'
import type { ISODate } from '../../types'
import { CHART_VARS } from './colors'
import { TimeLineChart, type LineSeriesDef } from './TimeLineChart'

export interface WealthPoint {
  date: ISODate
  carteira: number
  cdi: number
  ibovespa: number
  ipca?: number | null
}

type Key = 'carteira' | 'cdi' | 'ibovespa' | 'ipca'

const SERIES: LineSeriesDef<Key>[] = [
  { key: 'carteira', label: 'Sua carteira', color: CHART_VARS.portfolio, strong: true },
  { key: 'cdi', label: 'CDI', color: CHART_VARS.cdi },
  { key: 'ibovespa', label: 'Ibovespa', color: CHART_VARS.benchmark },
  { key: 'ipca', label: 'Inflação (IPCA)', color: CHART_VARS.ipca, dashed: true },
]

export function WealthChart({ data, height, className }: { data: WealthPoint[]; height?: number; className?: string }) {
  const hasIpca = data.some((d) => d.ipca != null)
  const series = hasIpca ? SERIES : SERIES.filter((s) => s.key !== 'ipca')
  const last = data[data.length - 1]
  const summary = last
    ? `Evolução do patrimônio. No fim do período: carteira ${formatBRL(last.carteira)}, CDI ${formatBRL(last.cdi)}, Ibovespa ${formatBRL(last.ibovespa)}.`
    : 'Evolução do patrimônio'
  return <TimeLineChart data={data} series={series} height={height} className={className} ariaLabel={summary} />
}
