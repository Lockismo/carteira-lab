import type { ComponentProps, ReactNode } from 'react'
import { cn } from './cn'

type CardElement = 'div' | 'section' | 'article' | 'aside'

export interface CardProps extends ComponentProps<'div'> {
  /** Elemento HTML do cartão (padrão: div). Use "section" quando tiver título próprio. */
  as?: CardElement
  /** Adiciona o padding interno padrão (útil para cartões simples, sem CardHeader/CardContent) */
  padded?: boolean
}

export function Card({ as: Tag = 'div', padded, className, ...props }: CardProps) {
  return (
    <Tag
      className={cn('min-w-0 rounded-xl border border-border bg-surface shadow-card', padded && 'p-4 sm:p-5', className)}
      {...props}
    />
  )
}

export interface CardHeaderProps extends ComponentProps<'div'> {
  /** Ações alinhadas à direita do título (botões, seletores) */
  actions?: ReactNode
}

export function CardHeader({ actions, className, children, ...props }: CardHeaderProps) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-x-4 gap-y-3 px-4 pt-4 sm:px-5 sm:pt-5', className)} {...props}>
      <div className="flex min-w-0 flex-1 flex-col gap-1">{children}</div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

type HeadingLevel = 'h2' | 'h3' | 'h4'

export interface CardTitleProps extends ComponentProps<'h3'> {
  as?: HeadingLevel
}

export function CardTitle({ as: Tag = 'h3', className, ...props }: CardTitleProps) {
  return <Tag className={cn('flex items-center gap-1.5 text-base font-semibold tracking-tight text-fg', className)} {...props} />
}

export function CardDescription({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('text-sm text-fg-muted', className)} {...props} />
}

export function CardContent({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('p-4 sm:p-5', className)} {...props} />
}

export function CardFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex flex-wrap items-center gap-3 border-t border-border px-4 py-3 text-sm text-fg-muted sm:px-5', className)}
      {...props}
    />
  )
}
