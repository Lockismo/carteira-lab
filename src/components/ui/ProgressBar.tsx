import { useId, type ComponentProps, type ReactNode } from 'react'
import { cn } from './cn'

export type ProgressTone = 'brand' | 'positive' | 'negative' | 'warning' | 'neutral'

const fills: Record<ProgressTone, string> = {
  brand: 'bg-brand',
  positive: 'bg-positive',
  negative: 'bg-negative',
  warning: 'bg-warning',
  neutral: 'bg-fg-subtle',
}

const valueColors: Record<ProgressTone, string> = {
  brand: 'text-fg',
  positive: 'text-positive',
  negative: 'text-negative',
  warning: 'text-warning',
  neutral: 'text-fg',
}

export interface ProgressBarProps extends Omit<ComponentProps<'div'>, 'children'> {
  /** Valor atual, na mesma escala de `max` (ex.: soma dos pesos 0,875 com max 1) */
  value: number
  /** Valor que representa a barra cheia (padrão: 1 = 100%) */
  max?: number
  /** Rótulo visível acima da barra (ex.: "Soma dos pesos") */
  label?: ReactNode
  /** Texto visível à direita do rótulo (ex.: "87,5% de 100%") */
  valueLabel?: ReactNode
  /** Rótulo acessível quando não há `label` visível */
  'aria-label'?: string
  /** Como o leitor de tela anuncia o valor (ex.: "87,5% de 100%"); padrão: percentual */
  valueText?: string
  tone?: ProgressTone
  size?: 'sm' | 'md'
}

/**
 * Barra de progresso (ex.: "soma dos pesos: 87,5% de 100%").
 * Acima do máximo, a barra fica cheia e o texto continua mostrando o valor real —
 * quem chama decide a cor (ex.: tone="negative" quando a soma passa de 100%).
 */
export function ProgressBar({
  value,
  max = 1,
  label,
  valueLabel,
  'aria-label': ariaLabel,
  valueText,
  tone = 'brand',
  size = 'md',
  className,
  ...props
}: ProgressBarProps) {
  const labelId = useId()
  const safeValue = Number.isFinite(value) ? value : 0
  const ratio = max > 0 ? Math.min(1, Math.max(0, safeValue / max)) : 0

  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)} {...props}>
      {(label || valueLabel) && (
        <div className="flex items-baseline justify-between gap-3 text-sm">
          {label && (
            <span id={labelId} className="min-w-0 truncate text-fg-muted">
              {label}
            </span>
          )}
          {valueLabel && <span className={cn('shrink-0 font-medium tabular-nums', valueColors[tone])}>{valueLabel}</span>}
        </div>
      )}
      <div
        role="progressbar"
        aria-labelledby={label ? labelId : undefined}
        aria-label={label ? undefined : ariaLabel}
        aria-valuemin={0}
        aria-valuemax={max}
        // aria-valuenow precisa ficar entre min e max; o valor real vai em aria-valuetext
        aria-valuenow={Math.min(max, Math.max(0, safeValue))}
        aria-valuetext={valueText ?? (typeof valueLabel === 'string' ? valueLabel : undefined)}
        className={cn('w-full overflow-hidden rounded-full bg-surface-3', size === 'sm' ? 'h-1.5' : 'h-2')}
      >
        <div
          className={cn('h-full rounded-full transition-[width] duration-300 ease-out', fills[tone])}
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
    </div>
  )
}
