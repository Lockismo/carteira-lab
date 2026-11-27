/**
 * "Drawdown ao longo do tempo": quanto a carteira está abaixo do seu último topo
 * (área abaixo de zero), com o Ibovespa como comparação e o fundo máximo marcado.
 */
import { useMemo, useState } from 'react'
import { Area, CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceDot, ReferenceLine, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts'
import type { NameType, ValueType } from 'recharts/types/component/DefaultTooltipContent'
import { formatDate, formatMonthYearShort, formatPercent } from '../../lib/format'
import type { ISODate } from '../../types'
import { ChartEmpty } from './ChartEmpty'
import { ChartLegend } from './ChartLegend'
import { ChartTooltip } from './ChartTooltip'
import { CHART_VARS } from './colors'
import { useElementSize } from './useElementSize'
import { cx, downsampleMinMax, isoToTime, niceTicks, timeTicks } from './utils'

export interface DrawdownPoint {
  date: ISODate
  carteira: number
  ibovespa?: number
}

export interface DrawdownMarker {
  value: number
  peakDate: ISODate
  troughDate: ISODate
  recoveryDate: ISODate | null
}

interface Props {
  data: DrawdownPoint[]
  maxDrawdown?: DrawdownMarker
  height?: number
  className?: string
}

type Row = DrawdownPoint & { t: number }

const isoFromTime = (t: number) => new Date(t).toISOString().slice(0, 10)

export function DrawdownChart({ data, maxDrawdown, height = 260, className }: Props) {
  const [ref, size] = useElementSize<HTMLDivElement>()
  const [showIbov, setShowIbov] = useState(true)
  const width = size.width
  const hasIbov = data.some((d) => d.ibovespa !== undefined)

  const rows = useMemo(() => {
    const full: Row[] = data.map((d) => ({ ...d, t: isoToTime(d.date) }))
    const troughIdx = maxDrawdown ? data.findIndex((d) => d.date === maxDrawdown.troughDate) : -1
    // O fundo verdadeiro nunca pode "subir" na redução: o índice do fundo é sempre mantido
    return downsampleMinMax(full, [(r) => r.carteira, (r) => r.ibovespa ?? null], Math.max(200, Math.round((width || 800) * 1.5)), troughIdx >= 0 ? [troughIdx] : [])
  }, [data, maxDrawdown, width])

  const yScale = useMemo(() => {
    let lo = 0
    for (const r of rows) {
      lo = Math.min(lo, r.carteira)
      if (showIbov && r.ibovespa !== undefined) lo = Math.min(lo, r.ibovespa)
    }
    return niceTicks(lo, 0, 4)
  }, [rows, showIbov])

  const xTicks = useMemo(() => timeTicks(data.map((d) => d.date), Math.max(2, Math.floor((width || 600) / 80))), [data, width])

  if (data.length < 2) return <ChartEmpty height={height} className={className} />

  const renderTooltip = ({ active, payload }: TooltipContentProps<ValueType, NameType>) => {
    if (!active || !payload?.length) return null
    const row = payload[0].payload as Row
    return (
      <ChartTooltip
        title={formatDate(row.date)}
        rows={[
          { key: 'c', label: 'Sua carteira', value: formatPercent(row.carteira, 1), color: CHART_VARS.portfolio, mark: 'area', strong: true },
          ...(showIbov && row.ibovespa !== undefined
            ? [{ key: 'i', label: 'Ibovespa', value: formatPercent(row.ibovespa, 1), color: CHART_VARS.benchmark, mark: 'line' as const }]
            : []),
        ]}
        footer="Distância até o último topo"
      />
    )
  }

  const troughT = maxDrawdown ? isoToTime(maxDrawdown.troughDate) : null
  const label = maxDrawdown
    ? `Drawdown ao longo do tempo. Maior queda: ${formatPercent(maxDrawdown.value, 1)}, de ${formatDate(maxDrawdown.peakDate)} a ${formatDate(maxDrawdown.troughDate)}.`
    : 'Drawdown ao longo do tempo'

  return (
    <div className={cx('chart-root flex flex-col gap-2', className)}>
      <ChartLegend
        items={[
          { key: 'c', label: 'Sua carteira', color: CHART_VARS.portfolio, mark: 'area', strong: true },
          ...(hasIbov ? [{ key: 'i', label: 'Ibovespa', color: CHART_VARS.benchmark, mark: 'line' as const, active: showIbov }] : []),
        ]}
        onToggle={(key) => key === 'i' && setShowIbov((v) => !v)}
      />
      <div ref={ref} role="img" aria-label={label} style={{ height }} className="w-full min-w-0">
        {width > 0 && (
          <ComposedChart width={width} height={height} data={rows} margin={{ top: 22, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={CHART_VARS.grid} />
            {maxDrawdown && (
              <ReferenceArea
                x1={isoToTime(maxDrawdown.peakDate)}
                x2={isoToTime(maxDrawdown.recoveryDate ?? data[data.length - 1].date)}
                fill={CHART_VARS.recoveryFill}
                strokeOpacity={0}
              />
            )}
            <XAxis
              dataKey="t"
              type="number"
              scale="time"
              domain={['dataMin', 'dataMax']}
              ticks={xTicks.ticks}
              tickFormatter={(t: number) => formatMonthYearShort(isoFromTime(t))}
              tick={{ fill: CHART_VARS.textSubtle, fontSize: 11 }}
              tickLine={false}
              axisLine={false}
            />
            <YAxis
              domain={[yScale.min, 0]}
              ticks={yScale.ticks}
              tickFormatter={(v: number) => formatPercent(v, 0)}
              tick={{ fill: CHART_VARS.textSubtle, fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={48}
            />
            <ReferenceLine y={0} stroke={CHART_VARS.zero} />
            <Tooltip content={renderTooltip} cursor={{ stroke: CHART_VARS.crosshair }} isAnimationActive={false} />
            <Area dataKey="carteira" type="linear" stroke={CHART_VARS.portfolio} strokeWidth={2} fill={CHART_VARS.drawdownFill} isAnimationActive={false} activeDot={{ r: 4, stroke: CHART_VARS.surface, strokeWidth: 2 }} />
            {hasIbov && showIbov && (
              <Line dataKey="ibovespa" type="linear" stroke={CHART_VARS.benchmark} strokeWidth={1.5} dot={false} isAnimationActive={false} />
            )}
            {maxDrawdown && troughT !== null && (
              <ReferenceDot
                x={troughT}
                y={maxDrawdown.value}
                r={5}
                fill={CHART_VARS.portfolio}
                stroke={CHART_VARS.surface}
                strokeWidth={2}
                label={{
                  value: `Máx.: ${formatPercent(maxDrawdown.value, 1)}`,
                  // Fundo perto da borda direita: rótulo à esquerda do ponto, para não ser cortado
                  position: troughT > isoToTime(data[0].date) + 0.8 * (isoToTime(data[data.length - 1].date) - isoToTime(data[0].date)) ? 'left' : 'bottom',
                  fill: CHART_VARS.text,
                  fontSize: 12,
                  fontWeight: 600,
                  className: 'chart-halo',
                }}
              />
            )}
          </ComposedChart>
        )}
      </div>
    </div>
  )
}
