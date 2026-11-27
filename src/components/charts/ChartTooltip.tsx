import type { CSSProperties, ReactNode } from 'react'
import { SeriesKey, type SeriesMark } from './SeriesKey'
import { cx } from './utils'

export interface ChartTooltipRow {
  key: string
  /** Nome da série (secundário) */
  label: string
  /** Valor principal (já formatado) — é o elemento de maior destaque */
  value: string
  /** Informação complementar, ex.: variação desde o início */
  detail?: string
  /** Tom do complemento: positivo/negativo pinta o texto com os tokens de status */
  detailTone?: 'positive' | 'negative' | 'neutral'
  color: string
  mark?: SeriesMark
  strong?: boolean
}

export interface ChartTooltipProps {
  title?: ReactNode
  rows: ChartTooltipRow[]
  footer?: ReactNode
  className?: string
  style?: CSSProperties
}

/**
 * Caixa de tooltip padrão dos gráficos, com os tokens do app (superfície, borda, sombra).
 * Hierarquia invertida em relação à legenda: o VALOR vem forte e o nome da série, discreto.
 * Cada linha é identificada por um traço curto da cor da série (não uma caixa colorida).
 */
export function ChartTooltip({ title, rows, footer, className, style }: ChartTooltipProps) {
  return (
    <div
      className={cx(
        'pointer-events-none max-w-[calc(100vw-2rem)] min-w-40 rounded-lg border border-border bg-surface px-3 py-2 text-xs text-fg shadow-popover',
        className,
      )}
      style={style}
    >
      {title != null && <div className="mb-1.5 font-medium text-fg-muted tabular">{title}</div>}
      {rows.length > 0 && (
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-2 gap-y-1">
          {rows.map((row) => (
            <div key={row.key} className="contents">
              <SeriesKey color={row.color} mark={row.mark} strong={row.strong} />
              <span className="truncate text-fg-muted">{row.label}</span>
              <span className="text-right font-semibold text-fg tabular">{row.value}</span>
              <span
                className={cx(
                  'text-right tabular',
                  row.detailTone === 'positive' && 'text-positive',
                  row.detailTone === 'negative' && 'text-negative',
                  (!row.detailTone || row.detailTone === 'neutral') && 'text-fg-subtle',
                )}
              >
                {row.detail ?? ''}
              </span>
            </div>
          ))}
        </div>
      )}
      {footer != null && <div className="mt-1.5 border-t border-border pt-1.5 text-fg-subtle">{footer}</div>}
    </div>
  )
}
