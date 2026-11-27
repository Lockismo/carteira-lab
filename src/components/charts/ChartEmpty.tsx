import { ChartLine } from 'lucide-react'
import type { ReactNode } from 'react'
import { cx } from './utils'

export interface ChartEmptyProps {
  height?: number
  title?: string
  hint?: ReactNode
  className?: string
}

/** Estado vazio comum a todos os gráficos: mantém a altura reservada (sem "pulo" no layout). */
export function ChartEmpty({ height = 280, title = 'Sem dados para exibir', hint, className }: ChartEmptyProps) {
  return (
    <div
      role="status"
      className={cx(
        'flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border-strong bg-surface-2/40 px-4 text-center',
        className,
      )}
      style={{ minHeight: height }}
    >
      <ChartLine aria-hidden className="size-6 text-fg-subtle" strokeWidth={1.75} />
      <p className="text-sm font-medium text-fg-muted">{title}</p>
      {hint && <p className="max-w-sm text-xs text-fg-subtle">{hint}</p>}
    </div>
  )
}
