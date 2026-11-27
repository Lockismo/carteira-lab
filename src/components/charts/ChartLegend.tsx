import { SeriesKey, type SeriesMark } from './SeriesKey'
import { cx } from './utils'

export interface ChartLegendItem {
  key: string
  label: string
  color: string
  mark?: SeriesMark
  strong?: boolean
  /** false = série oculta (só faz sentido com onToggle) */
  active?: boolean
  /** Texto extra ao lado do rótulo (ex.: peso "25,0%") */
  value?: string
}

export interface ChartLegendProps {
  items: ChartLegendItem[]
  /** Quando informado, cada item vira um botão que mostra/oculta a série */
  onToggle?: (key: string) => void
  className?: string
  /** Rótulo acessível do grupo */
  ariaLabel?: string
}

/**
 * Legenda dos gráficos. Sempre presente com 2+ séries (identidade nunca só pela cor).
 * Com onToggle, vira um grupo de botões alternáveis (aria-pressed): clicar oculta
 * ou mostra a série. Os textos usam tokens de texto; a cor fica só na chave ao lado.
 */
export function ChartLegend({ items, onToggle, className, ariaLabel = 'Legenda' }: ChartLegendProps) {
  if (items.length === 0) return null
  return (
    <ul className={cx('flex flex-wrap items-center gap-x-1 gap-y-1 text-xs', className)} aria-label={ariaLabel}>
      {items.map((item) => {
        const active = item.active !== false
        const content = (
          <>
            <span className={cx('inline-flex transition-opacity', !active && 'opacity-35')}>
              <SeriesKey color={item.color} mark={item.mark} strong={item.strong} />
            </span>
            <span className={cx(item.strong ? 'font-medium text-fg' : 'text-fg-muted', !active && 'text-fg-subtle line-through')}>
              {item.label}
            </span>
            {item.value && <span className="font-medium text-fg tabular">{item.value}</span>}
          </>
        )
        return (
          <li key={item.key} className="min-w-0">
            {onToggle ? (
              <button
                type="button"
                aria-pressed={active}
                title={active ? `Ocultar ${item.label}` : `Mostrar ${item.label}`}
                onClick={() => onToggle(item.key)}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 py-1 transition-colors hover:bg-surface-2 focus-visible:bg-surface-2"
              >
                {content}
              </button>
            ) : (
              <span className="inline-flex min-h-7 items-center gap-1.5 px-2 py-0.5">{content}</span>
            )}
          </li>
        )
      })}
    </ul>
  )
}
