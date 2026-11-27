import { LoaderCircle } from 'lucide-react'
import type { ComponentProps, MouseEvent, ReactNode } from 'react'
import { buttonClasses, type ButtonSize, type ButtonVariant } from './buttonStyles'

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: ButtonVariant
  size?: ButtonSize
  /** Mostra um indicador de carregamento e ignora cliques (sem perder o foco do teclado) */
  loading?: boolean
  /** Texto exibido enquanto carrega (padrão: mantém o texto do botão) */
  loadingText?: ReactNode
  leftIcon?: ReactNode
  rightIcon?: ReactNode
  fullWidth?: boolean
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  loadingText,
  leftIcon,
  rightIcon,
  fullWidth,
  className,
  children,
  type = 'button',
  onClick,
  ...props
}: ButtonProps) {
  // Durante o carregamento usamos aria-disabled (e não "disabled") para o botão não perder o foco
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (loading) {
      event.preventDefault()
      return
    }
    onClick?.(event)
  }

  return (
    <button
      type={type}
      className={buttonClasses({ variant, size, fullWidth, className })}
      aria-busy={loading || undefined}
      aria-disabled={loading || undefined}
      onClick={handleClick}
      {...props}
    >
      {loading ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : leftIcon}
      {loading && loadingText ? loadingText : children}
      {!loading && rightIcon}
    </button>
  )
}

export interface IconButtonProps extends Omit<ComponentProps<'button'>, 'children'> {
  /** Obrigatório: descreve a ação para leitores de tela (o botão só tem ícone) */
  'aria-label': string
  icon: ReactNode
  variant?: ButtonVariant
  size?: ButtonSize
}

export function IconButton({ icon, variant = 'ghost', size = 'md', className, type = 'button', title, ...props }: IconButtonProps) {
  return (
    <button
      type={type}
      // O título vira dica nativa ao passar o mouse; por padrão repete o rótulo acessível
      title={title ?? props['aria-label']}
      className={buttonClasses({ variant, size, iconOnly: true, className })}
      {...props}
    >
      {icon}
    </button>
  )
}
