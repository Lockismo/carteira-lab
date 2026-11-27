import type { ChangeEvent } from 'react'
import { cn } from './cn'
import { Input, type InputProps } from './Input'

export interface DateInputProps extends Omit<InputProps, 'type' | 'value' | 'defaultValue' | 'prefix' | 'suffix'> {
  /** Data ISO 'AAAA-MM-DD' ('' = vazio) */
  value: string
  /** Recebe a nova data ISO ('' quando o usuário apaga) */
  onValueChange?: (iso: string) => void
  /** Limites ISO 'AAAA-MM-DD' */
  min?: string
  max?: string
}

/**
 * Data com o seletor nativo do navegador (no celular abre o calendário do sistema).
 * O valor é sempre ISO; a exibição (dd/mm/aaaa) segue o idioma do navegador.
 */
export function DateInput({ value, onValueChange, onChange, className, ...props }: DateInputProps) {
  return (
    <Input
      {...props}
      type="date"
      value={value}
      onChange={(event: ChangeEvent<HTMLInputElement>) => {
        onChange?.(event)
        onValueChange?.(event.target.value)
      }}
      className={cn(
        // Safari (iPhone) centraliza a data e ignora a altura; estes ajustes deixam igual aos outros campos
        'appearance-none tabular-nums [&::-webkit-date-and-time-value]:text-left [&::-webkit-datetime-edit]:p-0',
        className,
      )}
    />
  )
}
