import { useId, type ReactNode } from 'react'
import { cn } from './cn'
import { joinIds, useFieldContext } from './fieldContext'

export interface SegmentedOption<T extends string> {
  value: T
  label: ReactNode
  disabled?: boolean
  /** Dica nativa ao passar o mouse */
  title?: string
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[]
  value: T | null | undefined
  onValueChange: (value: T) => void
  /** Rótulo do grupo (dispensável dentro de <Field>, que já liga o rótulo) */
  'aria-label'?: string
  'aria-labelledby'?: string
  'aria-describedby'?: string
  /** Nome do grupo de rádios (gerado automaticamente) */
  name?: string
  size?: 'sm' | 'md'
  /** Ocupa toda a largura disponível, dividindo o espaço entre as opções */
  fullWidth?: boolean
  disabled?: boolean
  className?: string
}

/**
 * Controle segmentado (ex.: "1 ano | 3 anos | 5 anos | Personalizado").
 * Por baixo são rádios nativos: Tab entra no grupo, as setas trocam a opção e
 * leitores de tela anunciam "botão de opção, 2 de 4, selecionado" sem código extra.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onValueChange,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  'aria-describedby': ariaDescribedby,
  name,
  size = 'md',
  fullWidth,
  disabled,
  className,
}: SegmentedControlProps<T>) {
  const field = useFieldContext()
  const autoId = useId()
  const groupName = name ?? `segmento${autoId}`

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledby ?? (ariaLabel ? undefined : field?.labelId)}
      aria-describedby={joinIds(ariaDescribedby, field?.describedBy)}
      aria-disabled={disabled || undefined}
      className={cn(
        'max-w-full gap-1 overflow-x-auto scrollbar-none rounded-lg border border-border bg-surface-2 p-1',
        fullWidth ? 'flex w-full' : 'inline-flex',
        className,
      )}
    >
      {options.map((option) => {
        const checked = option.value === value
        const isDisabled = disabled || option.disabled
        return (
          <label
            key={option.value}
            title={option.title}
            className={cn(
              'relative flex flex-auto items-center justify-center rounded-md font-medium whitespace-nowrap text-fg-muted select-none',
              'transition-[color,background-color,box-shadow] duration-150 hover:text-fg',
              // No celular, cada opção tem 40 px de altura (alvo de toque); com mouse, encolhe
              size === 'sm' ? 'h-10 px-2.5 text-sm sm:h-7 sm:px-2 sm:text-xs' : 'h-10 px-3 text-sm sm:h-8',
              // Selecionado: "pílula" clara com borda na cor da marca (contraste ≥ 3:1 com o trilho)
              'has-checked:bg-surface has-checked:text-brand has-checked:shadow-raised has-checked:ring-1 has-checked:ring-brand dark:has-checked:bg-surface-3',
              'has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-ring',
              isDisabled && 'cursor-not-allowed opacity-50 hover:text-fg-muted',
            )}
          >
            <input
              type="radio"
              className="peer sr-only"
              name={groupName}
              value={option.value}
              checked={checked}
              disabled={isDisabled}
              onChange={() => onValueChange(option.value)}
            />
            <span className="truncate">{option.label}</span>
          </label>
        )
      })}
    </div>
  )
}
