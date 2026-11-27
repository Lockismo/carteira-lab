import { createContext, useContext } from 'react'

/**
 * Ligação entre <Field> (rótulo, dica, erro) e o controle dentro dele.
 * Os campos (Input, PercentInput, Select, SegmentedControl…) leem este contexto
 * para receber id, aria-describedby e aria-invalid automaticamente.
 */
export interface FieldContextValue {
  controlId: string
  labelId: string
  /** ids da dica e do erro (quando existem), separados por espaço */
  describedBy: string | undefined
  invalid: boolean
  required: boolean
}

export const FieldContext = createContext<FieldContextValue | null>(null)

export function useFieldContext(): FieldContextValue | null {
  return useContext(FieldContext)
}

/** Junta ids de aria-describedby ignorando vazios */
export function joinIds(...ids: Array<string | undefined | null | false>): string | undefined {
  const s = ids.filter(Boolean).join(' ')
  return s || undefined
}

interface ControlA11yInput {
  id?: string
  'aria-describedby'?: string
  'aria-invalid'?: boolean | 'true' | 'false' | 'grammar' | 'spelling'
  invalid?: boolean
  required?: boolean
}

/** Mescla as props de acessibilidade do controle com as do <Field> que o envolve */
export function useFieldControl(props: ControlA11yInput, extraDescribedBy?: string) {
  const field = useFieldContext()
  const invalid = props.invalid ?? (props['aria-invalid'] === true || props['aria-invalid'] === 'true' || field?.invalid === true)
  return {
    id: props.id ?? field?.controlId,
    'aria-describedby': joinIds(props['aria-describedby'], field?.describedBy, extraDescribedBy),
    'aria-invalid': invalid || undefined,
    required: props.required ?? (field?.required || undefined),
    invalid,
  }
}
