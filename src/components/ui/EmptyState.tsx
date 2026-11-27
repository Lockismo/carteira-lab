import type { ComponentProps, ReactNode } from 'react'
import { cn } from './cn'

export interface EmptyStateProps extends Omit<ComponentProps<'div'>, 'title'> {
  icon?: ReactNode
  title: ReactNode
  description?: ReactNode
  /** Botões de ação (ex.: "Adicionar ativo") */
  action?: ReactNode
  /** Borda tracejada ao redor (para áreas vazias dentro de um card) */
  bordered?: boolean
  size?: 'sm' | 'md'
}

/** Estado vazio: explica por que não há nada para mostrar e o que fazer a seguir. */
export function EmptyState({ icon, title, description, action, bordered, size = 'md', className, ...props }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col items-center justify-center text-center',
        size === 'sm' ? 'gap-2 px-4 py-6' : 'gap-3 px-4 py-10 sm:px-6 sm:py-14',
        bordered && 'rounded-xl border border-dashed border-border-strong',
        className,
      )}
      {...props}
    >
      {icon && (
        <div
          aria-hidden="true"
          className={cn(
            'flex items-center justify-center rounded-full bg-surface-2 text-fg-subtle ring-1 ring-border',
            size === 'sm' ? 'size-10 [&_svg]:size-5' : 'size-12 [&_svg]:size-6',
          )}
        >
          {icon}
        </div>
      )}
      <div className="flex max-w-md flex-col gap-1">
        <p className={cn('font-semibold text-fg', size === 'sm' ? 'text-sm' : 'text-base')}>{title}</p>
        {description && <div className="text-sm leading-relaxed text-fg-muted">{description}</div>}
      </div>
      {action && <div className="mt-1 flex flex-wrap items-center justify-center gap-2">{action}</div>}
    </div>
  )
}
