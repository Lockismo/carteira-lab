import { useState, type FocusEvent, type KeyboardEvent, type ReactNode } from 'react'
import { formatNumber, parseBRNumber } from '../../lib/format'
import { Input, type InputProps } from './Input'

type BaseInputProps = Omit<InputProps, 'value' | 'defaultValue' | 'onChange' | 'type' | 'inputMode' | 'min' | 'max' | 'step'>

export interface NumericInputProps extends BaseInputProps {
  /** Valor controlado; null = campo vazio */
  value: number | null
  /**
   * Chamado a cada digitação (com o número já interpretado) e no blur (já arredondado e limitado a min/max).
   * O componente pai deve aceitar null (campo vazio) durante a edição.
   */
  onValueChange: (value: number | null) => void
  /** Casas decimais máximas exibidas/arredondadas ao sair do campo */
  decimals?: number
  /** Remove zeros finais ("12,50" → "12,5"; "10,00" → "10") */
  trimZeros?: boolean
  /** Limites, na MESMA escala de `value` */
  min?: number
  max?: number
  /** Incremento das setas ↑/↓ na escala exibida (Shift multiplica por 10). Sem `step`, as setas não alteram o valor. */
  step?: number
  /** Fator entre o número exibido e o valor (ex.: 100 para exibir 12,5 quando o valor é 0,125) */
  factor?: number
}

// Compara números tolerando ruído de ponto flutuante (ex.: 33,3 ÷ 100 = 0,33299999999999996)
function sameNumber(a: number | null, b: number | null): boolean {
  if (a === null || b === null) return a === b
  return Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(a), Math.abs(b))
}

function roundTo(value: number, decimals: number): number {
  const p = 10 ** decimals
  return Math.round((value + Number.EPSILON * Math.sign(value)) * p) / p
}

/**
 * Campo numérico com digitação brasileira ("12,5", "1.234,56").
 * Enquanto o usuário digita, mostramos exatamente o texto dele; ao sair do campo
 * (ou apertar Enter), o valor é arredondado, limitado e reformatado.
 */
export function NumericInput({
  value,
  onValueChange,
  decimals = 2,
  trimZeros = false,
  min,
  max,
  step,
  factor = 1,
  onFocus,
  onBlur,
  onKeyDown,
  placeholder,
  ...props
}: NumericInputProps) {
  // Texto em edição; null = não está editando (mostra o valor formatado)
  const [draft, setDraft] = useState<string | null>(null)

  const display = (v: number | null): string => {
    if (v === null || !Number.isFinite(v)) return ''
    const text = formatNumber(v * factor, decimals)
    return trimZeros && text.includes(',') ? text.replace(/0+$/, '').replace(/,$/, '') : text
  }
  const toValue = (text: string): number | null => {
    const parsed = parseBRNumber(text)
    return parsed === null ? null : parsed / factor
  }

  // Se o pai recusar/alterar o valor digitado, o campo passa a mostrar o valor do pai (comportamento controlado)
  let text: string
  if (draft === null) text = display(value)
  else text = sameNumber(toValue(draft), value) ? draft : display(value)

  const allowNegative = min === undefined || min < 0

  const normalize = (v: number | null): number | null => {
    if (v === null) return null
    let next = roundTo(v * factor, decimals) / factor
    if (min !== undefined) next = Math.max(min, next)
    if (max !== undefined) next = Math.min(max, next)
    return next
  }

  const commit = () => {
    const finalValue = normalize(draft === null ? value : toValue(draft))
    if (!sameNumber(finalValue, value)) onValueChange(finalValue)
    setDraft(null)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(event)
    if (event.defaultPrevented) return
    if (event.key === 'Enter') {
      commit()
      return
    }
    if (step && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault()
      const delta = (event.key === 'ArrowUp' ? 1 : -1) * step * (event.shiftKey ? 10 : 1)
      const base = (draft === null ? value : toValue(draft)) ?? 0
      const next = normalize(base + delta / factor)
      if (!sameNumber(next, value)) onValueChange(next)
      setDraft(display(next))
    }
  }

  return (
    <Input
      {...props}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      spellCheck={false}
      enterKeyHint="done"
      placeholder={placeholder}
      value={text}
      onChange={(event) => {
        // Só aceita caracteres de número (dígitos, vírgula, ponto e, se permitido, sinal de menos)
        let next = event.target.value.replace(/[−–]/g, '-').replace(allowNegative ? /[^\d.,-]/g : /[^\d.,]/g, '')
        if (next.length > 24) next = next.slice(0, 24)
        setDraft(next)
        const nextValue = toValue(next)
        if (!sameNumber(nextValue, value)) onValueChange(nextValue)
      }}
      onFocus={(event: FocusEvent<HTMLInputElement>) => {
        setDraft(text)
        onFocus?.(event)
      }}
      onBlur={(event: FocusEvent<HTMLInputElement>) => {
        commit()
        onBlur?.(event)
      }}
      onKeyDown={handleKeyDown}
    />
  )
}

export interface PercentInputProps extends Omit<NumericInputProps, 'factor' | 'suffix'> {
  /**
   * Escala do `value`:
   * - 'decimal' (padrão, convenção do projeto): 0,125 representa 12,5% — o usuário digita "12,5".
   * - 'percent': o valor já está em pontos percentuais (12,5 representa 12,5%).
   */
  scale?: 'decimal' | 'percent'
  suffix?: ReactNode
}

/** Campo de percentual: o usuário digita "12,5" e vê "12,5 %"; o valor emitido é 0,125 (escala decimal). */
export function PercentInput({ scale = 'decimal', trimZeros = true, suffix = '%', placeholder = '0', ...props }: PercentInputProps) {
  return (
    <NumericInput
      {...props}
      factor={scale === 'decimal' ? 100 : 1}
      trimZeros={trimZeros}
      suffix={suffix}
      placeholder={placeholder}
      className={props.className ?? 'text-right tabular-nums'}
    />
  )
}

export interface CurrencyInputProps extends Omit<NumericInputProps, 'factor' | 'prefix'> {
  prefix?: ReactNode
}

/** Campo de valor em reais: aceita "10000", "10.000" ou "10.000,50"; ao sair do campo mostra "10.000,00". */
export function CurrencyInput({ prefix = 'R$', placeholder = '0,00', ...props }: CurrencyInputProps) {
  return <NumericInput {...props} factor={1} prefix={prefix} placeholder={placeholder} className={props.className ?? 'tabular-nums'} />
}
