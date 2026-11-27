import type { ComponentProps } from 'react'
import { cn } from './cn'

/**
 * Conteúdo invisível na tela, mas lido por leitores de tela.
 * Ex.: <VisuallyHidden>(abre em nova aba)</VisuallyHidden>
 */
export function VisuallyHidden({ className, ...props }: ComponentProps<'span'>) {
  return <span className={cn('sr-only', className)} {...props} />
}
