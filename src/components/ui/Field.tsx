import { CircleExclamationPoint } from 'lucide-react'
import { useId, useMemo, type ReactNode } from 'react'
import { cn } from './cn'
import { FieldContext, joinIds, type FieldContextValue } from './fieldContext'

export interface FieldProps {
  label: ReactNode
  /** Texto de ajuda abaixo do campo */
  hint?: ReactNode
  /** Mensagem de erro (quando presente, o campo fica marcado como inválido) */
  error?: ReactNode
  required?: boolean
  /** Mostra "(opcional)" ao lado do rótulo */
  optional?: boolean
  /** Elemento ao lado do rótulo — normalmente um <InfoTip>. Fica FORA do <label> para não poluir o nome acessível. */
  labelAddon?: ReactNode
  /** Esconde o rótulo visualmente (continua disponível para leitores de tela) */
  hideLabel?: boolean
  /** id do controle (gerado automaticamente se omitido) */
  id?: string
  className?: string
  children: ReactNode
}

export function Field({ label, hint, error, required, optional, labelAddon, hideLabel, id, className, children }: FieldProps) {
  const autoId = useId()
  const controlId = id ?? `campo${autoId}`
  const labelId = `${controlId}-rotulo`
  const hintId = hint ? `${controlId}-dica` : undefined
  const errorId = error ? `${controlId}-erro` : undefined
  const invalid = Boolean(error)

  const ctx = useMemo<FieldContextValue>(
    () => ({ controlId, labelId, describedBy: joinIds(errorId, hintId), invalid, required: Boolean(required) }),
    [controlId, labelId, errorId, hintId, invalid, required],
  )

  return (
    <FieldContext.Provider value={ctx}>
      <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
        <div className={cn('flex min-h-5 items-center gap-1.5', hideLabel && !labelAddon && 'sr-only')}>
          <label id={labelId} htmlFor={controlId} className={cn('text-sm font-medium text-fg', hideLabel && 'sr-only')}>
            {label}
            {required && (
              <span className="text-negative" aria-hidden="true">
                {' '}
                *
              </span>
            )}
            {optional && <span className="font-normal text-fg-subtle"> (opcional)</span>}
          </label>
          {labelAddon}
        </div>
        {children}
        {error && (
          <p id={errorId} className="flex items-start gap-1.5 text-sm text-negative">
            <CircleExclamationPoint className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </p>
        )}
        {hint && (
          <p id={hintId} className="text-xs leading-relaxed text-fg-subtle">
            {hint}
          </p>
        )}
      </div>
    </FieldContext.Provider>
  )
}
