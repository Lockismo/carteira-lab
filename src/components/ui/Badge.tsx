import type { ComponentProps, ReactNode } from 'react'
import { cn } from './cn'

export type BadgeTone = 'neutral' | 'brand' | 'positive' | 'negative' | 'warning' | 'info'

const tones: Record<BadgeTone, string> = {
  neutral: 'bg-surface-2 text-fg-muted ring-border',
  brand: 'bg-brand-soft text-brand ring-brand/20',
  positive: 'bg-positive-soft text-positive ring-positive/20',
  negative: 'bg-negative-soft text-negative ring-negative/20',
  warning: 'bg-warning-soft text-warning ring-warning/25',
  info: 'bg-info-soft text-info ring-info/20',
}

const dots: Record<BadgeTone, string> = {
  neutral: 'bg-fg-subtle',
  brand: 'bg-brand',
  positive: 'bg-positive',
  negative: 'bg-negative',
  warning: 'bg-warning',
  info: 'bg-info',
}

export interface BadgeProps extends ComponentProps<'span'> {
  tone?: BadgeTone
  size?: 'sm' | 'md'
  /** Bolinha colorida antes do texto */
  dot?: boolean
  icon?: ReactNode
}

export function Badge({ tone = 'neutral', size = 'sm', dot, icon, className, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1 rounded-full font-medium whitespace-nowrap ring-1 ring-inset [&_svg]:size-3.5 [&_svg]:shrink-0',
        size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-sm',
        tones[tone],
        className,
      )}
      {...props}
    >
      {dot && <span aria-hidden="true" className={cn('size-1.5 rounded-full', dots[tone])} />}
      {icon}
      {children}
    </span>
  )
}
