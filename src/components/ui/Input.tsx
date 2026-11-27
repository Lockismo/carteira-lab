import { useId, type ComponentProps, type MouseEvent, type ReactNode } from 'react'
import { cn } from './cn'
import { controlClasses, type ControlSize } from './controlStyles'
import { useFieldControl } from './fieldContext'

export interface InputProps extends Omit<ComponentProps<'input'>, 'size' | 'prefix'> {
  size?: ControlSize
  /** Marca o campo como inválido (borda vermelha + aria-invalid). Dentro de <Field error>, é automático. */
  invalid?: boolean
  /** Texto/ícone fixo antes do valor (ex.: "R$") */
  prefix?: ReactNode
  /** Texto/ícone fixo depois do valor (ex.: "%") */
  suffix?: ReactNode
  /** Classes do contêiner visual (borda); `className` vai para o <input> */
  wrapperClassName?: string
}

export function Input({ size = 'md', invalid, prefix, suffix, wrapperClassName, className, ...props }: InputProps) {
  const autoId = useId()
  const isTextAdornment = (node: ReactNode) => typeof node === 'string' || typeof node === 'number'
  // Prefixo/sufixo em texto ("R$", "%") entram na descrição acessível do campo
  const prefixId = prefix != null && isTextAdornment(prefix) ? `prefixo${autoId}` : undefined
  const suffixId = suffix != null && isTextAdornment(suffix) ? `sufixo${autoId}` : undefined
  const a11y = useFieldControl({ ...props, invalid }, [prefixId, suffixId].filter(Boolean).join(' ') || undefined)

  // Clicar no prefixo/sufixo também foca o campo
  const focusInput = (event: MouseEvent<HTMLDivElement>) => {
    const input = event.currentTarget.querySelector('input')
    if (input && event.target !== input && !input.disabled) {
      event.preventDefault()
      input.focus()
    }
  }

  return (
    <div
      className={controlClasses({
        size,
        invalid: a11y.invalid,
        focus: 'within',
        className: cn('flex items-center has-disabled:cursor-not-allowed has-disabled:bg-surface-2 has-disabled:opacity-60', wrapperClassName),
      })}
      onMouseDown={focusInput}
    >
      {prefix != null && (
        <span id={prefixId} className="flex shrink-0 select-none items-center pl-3 text-fg-subtle [&_svg]:size-4">
          {prefix}
        </span>
      )}
      <input
        {...props}
        id={a11y.id}
        aria-describedby={a11y['aria-describedby']}
        aria-invalid={a11y['aria-invalid']}
        required={a11y.required}
        className={cn(
          'h-full w-full min-w-0 flex-1 rounded-[inherit] bg-transparent px-3 text-fg placeholder:text-fg-subtle focus-visible:outline-hidden disabled:cursor-not-allowed',
          prefix != null && 'pl-2',
          suffix != null && 'pr-2',
          className,
        )}
      />
      {suffix != null && (
        <span id={suffixId} className="flex shrink-0 select-none items-center pr-3 text-fg-subtle [&_svg]:size-4">
          {suffix}
        </span>
      )}
    </div>
  )
}
