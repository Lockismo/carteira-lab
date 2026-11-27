import { cn } from './cn'

export type ControlSize = 'sm' | 'md' | 'lg'

/*
 * Estilo comum de campos (input, select, data).
 * - Fonte de 16 px no celular: abaixo disso o Safari do iPhone dá zoom ao focar o campo.
 * - Altura mínima de 40 px no celular (alvo de toque).
 */
const heights: Record<ControlSize, string> = {
  sm: 'h-10 sm:h-9 text-base sm:text-sm',
  md: 'h-10 text-base sm:text-sm',
  lg: 'h-12 text-base',
}

export function controlClasses({
  size = 'md',
  invalid = false,
  focus = 'self',
  className,
}: {
  size?: ControlSize
  invalid?: boolean
  /** "within": o foco está num elemento interno (input dentro de um wrapper com prefixo/sufixo) */
  focus?: 'self' | 'within'
  className?: string
}): string {
  const focusRing =
    focus === 'within'
      ? invalid
        ? 'focus-within:border-negative focus-within:ring-3 focus-within:ring-negative/20'
        : 'focus-within:border-brand focus-within:ring-3 focus-within:ring-brand/20'
      : invalid
        ? 'focus:border-negative focus:ring-3 focus:ring-negative/20 focus-visible:outline-hidden'
        : 'focus:border-brand focus:ring-3 focus:ring-brand/20 focus-visible:outline-hidden'
  return cn(
    'w-full min-w-0 rounded-lg border bg-surface text-fg shadow-card transition-[border-color,box-shadow] duration-150',
    heights[size],
    invalid ? 'border-negative' : 'border-input hover:border-fg-subtle',
    focusRing,
    className,
  )
}
