import { LoaderCircle } from 'lucide-react'
import type { ComponentProps } from 'react'
import { cn } from './cn'

export type SpinnerSize = 'sm' | 'md' | 'lg'

const sizes: Record<SpinnerSize, string> = {
  sm: 'size-4',
  md: 'size-5',
  lg: 'size-8',
}

export interface SpinnerProps extends Omit<ComponentProps<'span'>, 'children'> {
  size?: SpinnerSize
  /** Texto para leitores de tela. Use `label={null}` quando o texto já estiver visível ao lado. */
  label?: string | null
}

/** Indicador de carregamento. Com `label`, é anunciado como região de status. */
export function Spinner({ size = 'md', label = 'Carregando…', className, ...props }: SpinnerProps) {
  return (
    <span
      role={label ? 'status' : undefined}
      className={cn('inline-flex shrink-0 items-center justify-center text-brand', className)}
      {...props}
    >
      <LoaderCircle aria-hidden="true" className={cn('animate-spin', sizes[size])} />
      {label && <span className="sr-only">{label}</span>}
    </span>
  )
}
