import { ChevronDown } from 'lucide-react'
import type { ComponentProps } from 'react'
import { cn } from './cn'
import { controlClasses, type ControlSize } from './controlStyles'
import { useFieldControl } from './fieldContext'

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

export interface SelectProps extends Omit<ComponentProps<'select'>, 'size'> {
  size?: ControlSize
  invalid?: boolean
  /** Atalho para gerar as <option>; também é possível passar children */
  options?: readonly SelectOption[]
  /** Texto da primeira opção vazia (desabilitada), ex.: "Selecione…" */
  placeholder?: string
  wrapperClassName?: string
}

/** Select nativo (melhor no celular e acessível por padrão), com o visual dos outros campos. */
export function Select({ size = 'md', invalid, options, placeholder, wrapperClassName, className, children, ...props }: SelectProps) {
  const a11y = useFieldControl({ ...props, invalid })
  return (
    <div className={cn('relative min-w-0', wrapperClassName)}>
      <select
        {...props}
        id={a11y.id}
        aria-describedby={a11y['aria-describedby']}
        aria-invalid={a11y['aria-invalid']}
        required={a11y.required}
        className={controlClasses({
          size,
          invalid: a11y.invalid,
          className: cn('appearance-none truncate pr-10 pl-3 disabled:cursor-not-allowed disabled:bg-surface-2 disabled:opacity-60', className),
        })}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options?.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
        {children}
      </select>
      <ChevronDown aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-fg-subtle" />
    </div>
  )
}
