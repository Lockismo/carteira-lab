/** Patrimônio da mesma carteira com cada regra de rebalanceamento, em R$. */
import type { ISODate } from '../../types'
import { CHART_VARS } from './colors'
import { TimeLineChart, type LineSeriesDef } from './TimeLineChart'

export interface RebalancePoint {
  date: ISODate
  nenhum: number
  mensal: number
  trimestral: number
  anual: number
}

type Key = 'nenhum' | 'mensal' | 'trimestral' | 'anual'

const SERIES: LineSeriesDef<Key>[] = [
  { key: 'nenhum', label: 'Sem rebalanceamento', color: CHART_VARS.rebalNenhum, strong: true },
  { key: 'mensal', label: 'Mensal', color: CHART_VARS.rebalMensal },
  { key: 'trimestral', label: 'Trimestral', color: CHART_VARS.rebalTrimestral },
  { key: 'anual', label: 'Anual', color: CHART_VARS.rebalAnual },
]

export function RebalanceChart({ data, height, className }: { data: RebalancePoint[]; height?: number; className?: string }) {
  return (
    <TimeLineChart
      data={data}
      series={SERIES}
      height={height}
      className={className}
      ariaLabel="Patrimônio da carteira sem rebalanceamento e com rebalanceamento mensal, trimestral e anual"
    />
  )
}
