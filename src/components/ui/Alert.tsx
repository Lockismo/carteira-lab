import { CircleCheck, CircleExclamationPoint, Info, TriangleExclamationPoint, X } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from './cn'

export type AlertVariant = 'info' | 'warning' | 'error' | 'success'

const styles: Record<AlertVariant, { box: string; icon: string }> = {
  info: { box: 'border-info/25 bg-info-soft', icon: 'text-info' },
  warning: { box: 'border-warning/30 bg-warning-soft', icon: 'text-warning' },
  error: { box: 'border-negative/30 bg-negative-soft', icon: 'text-negative' },
  success: { box: 'border-positive/25 bg-positive-soft', icon: 'text-positive' },
}

const icons: Record<AlertVariant, ReactNode> = {
  info: <Info />,
  warning: <TriangleExclamationPoint />,
  error: <CircleExclamationPoint />,
  success: <CircleCheck />,
}

export interface AlertProps extends Omit<ComponentProps<'div'>, 'title'> {
  variant?: AlertVariant
  title?: ReactNode
  /** Botão/link de ação (ex.: "Tentar novamente") */
  action?: ReactNode
  /** Ícone personalizado; `false` remove o ícone */
  icon?: ReactNode | false
  /** Mostra um "X" para fechar o aviso */
  onDismiss?: () => void
  /** Rótulo do botão de fechar (padrão: "Fechar aviso") */
  dismissLabel?: string
}

/**
 * Caixa de aviso. Erros usam role="alert" (lidos imediatamente pelo leitor de tela);
 * os demais usam role="status" (anunciados sem interromper). Passe `role` para mudar.
 */
export function Alert({
  variant = 'info',
  title,
  action,
  icon,
  onDismiss,
  dismissLabel = 'Fechar aviso',
  className,
  children,
  role,
  ...props
}: AlertProps) {
  const s = styles[variant]
  const shownIcon = icon === false ? null : (icon ?? icons[variant])
  return (
    <div
      role={role ?? (variant === 'error' ? 'alert' : 'status')}
      className={cn('flex min-w-0 gap-3 rounded-xl border p-4 text-sm', s.box, className)}
      {...props}
    >
      {shownIcon && (
        <span aria-hidden="true" className={cn('mt-px shrink-0 [&_svg]:size-5', s.icon)}>
          {shownIcon}
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {title && <p className="font-semibold text-fg">{title}</p>}
        {children && <div className="leading-relaxed text-fg-muted [&_a]:font-medium [&_a]:text-fg [&_a]:underline">{children}</div>}
        {action && <div className="mt-2 flex flex-wrap items-center gap-2">{action}</div>}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={dismissLabel}
          title={dismissLabel}
          className="-mt-2 -mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-fg-subtle transition-colors hover:bg-surface/60 hover:text-fg sm:size-8"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      )}
    </div>
  )
}
