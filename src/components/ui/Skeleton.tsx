import type { ComponentProps } from 'react'
import { cn } from './cn'

/**
 * Bloco "fantasma" exibido enquanto os dados carregam (reserva o espaço e evita saltos de layout).
 * É decorativo (aria-hidden): o estado de carregamento deve ser anunciado pelo contêiner (aria-busy / Spinner).
 * Ex.: <Skeleton className="h-8 w-32" />
 */
export function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return <div aria-hidden="true" className={cn('animate-pulse rounded-md bg-surface-3', className)} {...props} />
}

export interface SkeletonTextProps extends ComponentProps<'div'> {
  /** Número de linhas (a última fica mais curta, como um parágrafo de verdade) */
  lines?: number
}

/** Várias linhas de texto fantasma */
export function SkeletonText({ lines = 3, className, ...props }: SkeletonTextProps) {
  return (
    <div aria-hidden="true" className={cn('flex flex-col gap-2', className)} {...props}>
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className={cn('h-3.5 animate-pulse rounded bg-surface-3', i === lines - 1 && lines > 1 ? 'w-3/5' : 'w-full')} />
      ))}
    </div>
  )
}
