import { cn } from './cn'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

/*
 * Alturas: no celular (< 640 px) nenhum botão fica abaixo de 40 px de altura (alvo de toque);
 * a partir de "sm" o tamanho pequeno encolhe para 32 px, mais adequado ao mouse.
 */
const base =
  'inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium ' +
  'transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50 aria-disabled:opacity-60 ' +
  '[&_svg]:pointer-events-none [&_svg]:shrink-0'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-brand text-brand-fg shadow-raised hover:bg-brand-hover',
  secondary: 'border border-border-strong bg-surface text-fg shadow-card hover:bg-surface-2',
  ghost: 'text-fg-muted hover:bg-surface-2 hover:text-fg',
  // Ação destrutiva discreta: o vermelho aparece só no texto e no hover (vermelho é reservado para valores negativos)
  danger: 'border border-border-strong bg-surface text-negative hover:border-negative/40 hover:bg-negative-soft',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'h-10 px-3 text-sm sm:h-8 sm:px-2.5 [&_svg]:size-4',
  md: 'h-10 px-4 text-sm [&_svg]:size-4',
  lg: 'h-12 px-5 text-base [&_svg]:size-5',
}

const iconSizes: Record<ButtonSize, string> = {
  sm: 'size-10 sm:size-8 [&_svg]:size-4',
  md: 'size-10 [&_svg]:size-[1.125rem]',
  lg: 'size-12 [&_svg]:size-5',
}

export interface ButtonClassOptions {
  variant?: ButtonVariant
  size?: ButtonSize
  fullWidth?: boolean
  /** Botão quadrado só com ícone */
  iconOnly?: boolean
  className?: string
}

/**
 * Classes de botão reutilizáveis — úteis para estilizar links (<a>, <Link>) como botões.
 * Ex.: <Link to="/" className={buttonClasses({ variant: 'secondary' })}>Voltar</Link>
 */
export function buttonClasses({ variant = 'primary', size = 'md', fullWidth, iconOnly, className }: ButtonClassOptions = {}): string {
  return cn(base, variants[variant], iconOnly ? iconSizes[size] : sizes[size], fullWidth && 'w-full', className)
}
