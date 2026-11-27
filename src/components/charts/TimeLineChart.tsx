/**
 * Gráfico de linhas no tempo (valores em R$), base do "Evolução do patrimônio" e da
 * comparação de rebalanceamento.
 *
 * - Eixo X numérico (ms UTC) com marcas no 1º pregão do mês, densidade conforme a largura.
 * - Séries longas (~1.250 pregões) são reduzidas preservando extremos (downsampleMinMax).
 * - Legenda clicável (mostra/oculta séries), crosshair + tooltip com valor e variação.
 */
import { useMemo, useState } from 'react'
import { CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts'
import type { NameType, ValueType } from 'recharts/types/component/DefaultTooltipContent'
import { formatBRL, formatBRLCompact, formatDate, formatMonthYearShort, formatPercent } from '../../lib/format'
import type { ISODate } from '../../types'
import { ChartEmpty } from './ChartEmpty'
import { ChartLegend } from './ChartLegend'
import { ChartTooltip } from './ChartTooltip'
import { CHART_VARS } from './colors'
import type { SeriesMark } from './SeriesKey'
import { useElementSize } from './useElementSize'
import { cx, downsampleMinMax, isFiniteNumber, isoToTime, niceTicks, timeTicks } from './utils'

export interface LineSeriesDef<K extends string> {
  key: K
  label: string
  color: string
  /** Série principal (traço mais grosso, destaque na legenda) */
  strong?: boolean
  dashed?: boolean
}

export type TimeRow<K extends string> = { date: ISODate } & Partial<Record<K, number | null>>

interface TimeLineChartProps<K extends string> {
  data: TimeRow<K>[]
  series: LineSeriesDef<K>[]
  height?: number
  className?: string
  /** Descrição acessível (resumo em texto do gráfico) */
  ariaLabel: string
}

type Row = { t: number; date: ISODate } & Record<string, number | null | string>

function isoFromTime(t: number): ISODate {
  return new Date(t).toISOString().slice(0, 10)
}

export function TimeLineChart<K extends string>({ data, series, height = 300, className, ariaLabel }: TimeLineChartProps<K>) {
  const [ref, size] = useElementSize<HTMLDivElement>()
  const [hidden, setHidden] = useState<Set<string>>(() => new Set())
  const width = size.width

  const visible = series.filter((s) => !hidden.has(s.key))

  // Pontos do gráfico (reduzidos para ~2 por pixel útil) e primeiro valor de cada série
  const { rows, first } = useMemo(() => {
    const full: Row[] = data.map((d) => ({ ...(d as Record<string, number | null>), date: d.date, t: isoToTime(d.date) }) as Row)
    const budget = Math.max(200, Math.round((width || 800) * 1.5))
    const accessors = series.map((s) => (r: Row) => r[s.key] as number | null)
    const reduced = downsampleMinMax(full, accessors, budget)
    const firstValues: Record<string, number | null> = {}
    for (const s of series) {
      const v = data.find((d) => isFiniteNumber(d[s.key]))?.[s.key]
      firstValues[s.key] = isFiniteNumber(v) ? v : null
    }
    return { rows: reduced, first: firstValues }
  }, [data, series, width])

  const yScale = useMemo(() => {
    let lo = Infinity
    let hi = -Infinity
    for (const r of rows) {
      for (const s of visible) {
        const v = r[s.key]
        if (isFiniteNumber(v)) {
          lo = Math.min(lo, v)
          hi = Math.max(hi, v)
        }
      }
    }
    return niceTicks(lo, hi, height < 260 ? 4 : 5)
  }, [rows, visible, height])

  const xTicks = useMemo(
    () => timeTicks(data.map((d) => d.date), Math.max(2, Math.floor((width || 600) / 80))),
    [data, width],
  )

  if (data.length < 2) return <ChartEmpty height={height} className={className} />

  const toggle = (key: string) =>
    setHidden((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else if (series.length - next.size > 1) next.add(key) // sempre ao menos uma série visível
      return next
    })

  const renderTooltip = ({ active, payload }: TooltipContentProps<ValueType, NameType>) => {
    if (!active || !payload?.length) return null
    const row = payload[0].payload as Row
    return (
      <ChartTooltip
        title={formatDate(row.date)}
        rows={visible.flatMap((s) => {
          const v = row[s.key]
          if (!isFiniteNumber(v)) return []
          const f = first[s.key]
          const change = f ? v / f - 1 : null
          return [
            {
              key: s.key,
              label: s.label,
              value: formatBRL(v),
              detail: change === null ? undefined : formatPercent(change, 1, true),
              detailTone: change === null ? undefined : change > 0 ? 'positive' : change < 0 ? 'negative' : 'neutral',
              color: s.color,
              mark: (s.dashed ? 'dashed' : 'line') as SeriesMark,
              strong: s.strong,
            },
          ]
        })}
      />
    )
  }

  return (
    <div className={cx('chart-root flex flex-col gap-2', className)}>
      <ChartLegend
        items={series.map((s) => ({
          key: s.key,
          label: s.label,
          color: s.color,
          mark: s.dashed ? 'dashed' : 'line',
          strong: s.strong,
          active: !hidden.has(s.key),
        }))}
        onToggle={toggle}
        ariaLabel="Séries do gráfico (clique para mostrar ou ocultar)"
      />
      <div ref={ref} role="img" aria-label={ariaLabel} style={{ height }} className="w-full min-w-0">
        {width > 0 && (
          <LineChart width={width} height={height} data={rows} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={CHART_VARS.grid} />
            <XAxis
              dataKey="t"
              type="number"
              scale="time"
              domain={['dataMin', 'dataMax']}
              ticks={xTicks.ticks}
              tickFormatter={(t: number) => (xTicks.unit === 'day' ? formatDate(isoFromTime(t)).slice(0, 5) : formatMonthYearShort(isoFromTime(t)))}
              tick={{ fill: CHART_VARS.textSubtle, fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: CHART_VARS.axis }}
              minTickGap={8}
            />
            <YAxis
              domain={[yScale.min, yScale.max]}
              ticks={yScale.ticks}
              tickFormatter={(v: number) => formatBRLCompact(v)}
              tick={{ fill: CHART_VARS.textSubtle, fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={width < 420 ? 56 : 68}
            />
            <Tooltip content={renderTooltip} cursor={{ stroke: CHART_VARS.crosshair, strokeWidth: 1 }} isAnimationActive={false} />
            {visible.map((s) => (
              <Line
                key={s.key}
                dataKey={s.key}
                name={s.label}
                type="linear"
                stroke={s.color}
                strokeWidth={s.strong ? 2.5 : 1.75}
                strokeDasharray={s.dashed ? '5 4' : undefined}
                dot={false}
                activeDot={{ r: 4, strokeWidth: 2, stroke: CHART_VARS.surface }}
                isAnimationActive={false}
                connectNulls={false}
              />
            ))}
          </LineChart>
        )}
      </div>
    </div>
  )
}
