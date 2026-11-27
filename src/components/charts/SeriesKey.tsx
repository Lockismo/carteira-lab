/**
 * Chave visual de uma série (legenda e tooltip): espelha a marca do gráfico —
 * traço para linhas (contínuo ou tracejado), quadrado para áreas/fatias e
 * as formas dos marcadores da fronteira (círculo, estrela, losango).
 * A identidade nunca depende só da cor: a forma e o rótulo acompanham.
 */
import { starPath } from './utils'

export type SeriesMark = 'line' | 'dashed' | 'area' | 'square' | 'dot' | 'star' | 'diamond' | 'triangle'

export interface SeriesKeyProps {
  color: string
  mark?: SeriesMark
  /** Linha mais grossa para a série principal (Carteira) */
  strong?: boolean
  className?: string
}

export function SeriesKey({ color, mark = 'line', strong, className }: SeriesKeyProps) {
  const common = { 'aria-hidden': true, focusable: false, className: className ?? 'shrink-0' } as const
  switch (mark) {
    case 'line':
    case 'dashed':
      return (
        <svg width="16" height="10" viewBox="0 0 16 10" {...common}>
          <line
            x1="1.5"
            y1="5"
            x2="14.5"
            y2="5"
            stroke={color}
            strokeWidth={strong ? 3 : 2}
            strokeLinecap="round"
            strokeDasharray={mark === 'dashed' ? '3 3' : undefined}
          />
        </svg>
      )
    case 'area':
      return (
        <svg width="14" height="10" viewBox="0 0 14 10" {...common}>
          <rect x="0.5" y="1.5" width="13" height="7" rx="2" fill={color} fillOpacity={0.25} />
          <line x1="0.5" y1="1.5" x2="13.5" y2="1.5" stroke={color} strokeWidth="2" strokeLinecap="round" />
        </svg>
      )
    case 'square':
      return (
        <svg width="10" height="10" viewBox="0 0 10 10" {...common}>
          <rect x="0" y="0" width="10" height="10" rx="2.5" fill={color} />
        </svg>
      )
    case 'dot':
      return (
        <svg width="10" height="10" viewBox="0 0 10 10" {...common}>
          <circle cx="5" cy="5" r="4.5" fill={color} />
        </svg>
      )
    case 'star':
      return (
        <svg width="12" height="12" viewBox="-6 -6 12 12" {...common}>
          <path d={starPath(5.8, 2.6)} fill={color} />
        </svg>
      )
    case 'diamond':
      return (
        <svg width="11" height="11" viewBox="-5.5 -5.5 11 11" {...common}>
          <path d="M0 -5.2 L5.2 0 L0 5.2 L-5.2 0 Z" fill={color} />
        </svg>
      )
    case 'triangle':
      return (
        <svg width="11" height="11" viewBox="-5.5 -5.5 11 11" {...common}>
          <path d="M0 -5 L5 4.2 L-5 4.2 Z" fill={color} />
        </svg>
      )
  }
}
