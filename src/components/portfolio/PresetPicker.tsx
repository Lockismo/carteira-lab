/** Atalhos para as carteiras de exemplo (conservadora, moderada, arrojada). */
import { Gauge, Rocket, Shield } from 'lucide-react'
import type { ReactNode } from 'react'
import { PRESETS, type PresetId } from '../../content/presets'
import { cn } from '../ui/cn'

const ICONS: Record<PresetId, ReactNode> = {
  conservadora: <Shield aria-hidden="true" />,
  moderada: <Gauge aria-hidden="true" />,
  arrojada: <Rocket aria-hidden="true" />,
}

interface PresetPickerProps {
  activeId: PresetId | null
  onSelect: (id: PresetId) => void
}

export function PresetPicker({ activeId, onSelect }: PresetPickerProps) {
  return (
    <div role="group" aria-label="Carteiras de exemplo" className="grid grid-cols-3 gap-2">
      {PRESETS.map((p) => {
        const active = p.id === activeId
        return (
          <button
            key={p.id}
            type="button"
            aria-pressed={active}
            title={p.description}
            onClick={() => onSelect(p.id)}
            className={cn(
              'flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-center text-sm font-medium transition-colors',
              '[&_svg]:size-4',
              active
                ? 'border-brand bg-brand-soft text-brand'
                : 'border-border bg-surface text-fg-muted hover:border-border-strong hover:bg-surface-2 hover:text-fg',
            )}
          >
            {ICONS[p.id]}
            <span>{p.name}</span>
          </button>
        )
      })}
    </div>
  )
}
