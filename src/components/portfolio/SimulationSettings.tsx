/**
 * Período de análise (1, 3, 5 anos ou personalizado), valor inicial e rebalanceamento.
 */
import { REBALANCE_SHORT_LABEL } from '../../content/labels'
import { formatDate } from '../../lib/format'
import type { ISODate, PeriodPresetId, PeriodSelection, RebalanceFrequency } from '../../types'
import { DateInput } from '../ui/DateInput'
import { Field } from '../ui/Field'
import { CurrencyInput } from '../ui/NumericInput'
import { SegmentedControl } from '../ui/SegmentedControl'
import type { ReactNode } from 'react'

const PERIOD_OPTIONS: { value: PeriodPresetId; label: string }[] = [
  { value: '1a', label: '1 ano' },
  { value: '3a', label: '3 anos' },
  { value: '5a', label: '5 anos' },
  { value: 'personalizado', label: 'Personalizado' },
]

const REBALANCE_OPTIONS: { value: RebalanceFrequency; label: string }[] = (['nenhum', 'mensal', 'trimestral', 'anual'] as const).map(
  (value) => ({ value, label: REBALANCE_SHORT_LABEL[value] }),
)

interface SimulationSettingsProps {
  period: PeriodSelection
  initialValue: number
  rebalance: RebalanceFrequency
  /** Limites do calendário disponível (para o período personalizado) */
  availableRange: { min: ISODate; max: ISODate } | null
  /** Janela efetivamente analisada (mostrada como confirmação) */
  effectiveRange?: { start: ISODate; end: ISODate } | null
  onPeriodChange: (period: PeriodSelection) => void
  onInitialValueChange: (value: number) => void
  onRebalanceChange: (value: RebalanceFrequency) => void
  /** InfoTip ao lado de "Rebalanceamento" */
  rebalanceInfo?: ReactNode
  initialValueError?: string
  periodError?: string
}

export function SimulationSettings({
  period,
  initialValue,
  rebalance,
  availableRange,
  effectiveRange,
  onPeriodChange,
  onInitialValueChange,
  onRebalanceChange,
  rebalanceInfo,
  initialValueError,
  periodError,
}: SimulationSettingsProps) {
  const custom = period.preset === 'personalizado'

  const selectPreset = (preset: PeriodPresetId) => {
    if (preset !== 'personalizado') return onPeriodChange({ preset })
    // Ao abrir o personalizado, sugerimos a janela atual como ponto de partida
    onPeriodChange({
      preset,
      start: period.start ?? effectiveRange?.start ?? availableRange?.min,
      end: period.end ?? effectiveRange?.end ?? availableRange?.max,
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <Field
        label="Período de análise"
        error={periodError}
        hint={
          effectiveRange && !periodError
            ? `Analisando de ${formatDate(effectiveRange.start)} a ${formatDate(effectiveRange.end)}.`
            : undefined
        }
      >
        <SegmentedControl options={PERIOD_OPTIONS} value={period.preset} onValueChange={selectPreset} fullWidth />
      </Field>

      {custom && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Início">
            <DateInput
              value={period.start ?? ''}
              min={availableRange?.min}
              max={period.end ?? availableRange?.max}
              onValueChange={(start) => onPeriodChange({ ...period, start: start || undefined })}
            />
          </Field>
          <Field label="Fim">
            <DateInput
              value={period.end ?? ''}
              min={period.start ?? availableRange?.min}
              max={availableRange?.max}
              onValueChange={(end) => onPeriodChange({ ...period, end: end || undefined })}
            />
          </Field>
        </div>
      )}

      <Field label="Valor inicial investido" error={initialValueError}>
        <CurrencyInput
          value={initialValue}
          onValueChange={(v) => onInitialValueChange(v ?? 0)}
          decimals={2}
          min={0}
        />
      </Field>

      <Field label="Rebalanceamento" labelAddon={rebalanceInfo} hint="Volta aos pesos-alvo no último pregão de cada período.">
        <SegmentedControl options={REBALANCE_OPTIONS} value={rebalance} onValueChange={onRebalanceChange} fullWidth size="sm" />
      </Field>
    </div>
  )
}
