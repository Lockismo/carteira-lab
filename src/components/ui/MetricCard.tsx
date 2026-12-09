import { useId, type ComponentProps, type ReactNode } from 'react'
import type { TermoId } from '../../content/glossario'
import { cn } from './cn'
import { InfoTip } from './InfoTip'
import { Skeleton } from './Skeleton'

export type MetricTone = 'positive' | 'negative' | 'neutral'

const toneClasses: Record<MetricTone, string> = {
  positive: 'text-positive',
  negative: 'text-negative',
  neutral: 'text-fg',
}

/** Linha de comparação estruturada, ex.: { label: 'CDI', value: '12,30%' } → "CDI: 12,30%" */
export interface MetricComparison {
  label: ReactNode
  value: ReactNode
  tone?: MetricTone
}

export interface MetricCardProps extends Omit<ComponentProps<'div'>, 'children'> {
  /** Nome da métrica (ex.: "Retorno acumulado") */
  label: string
  /** Termo do glossário para o "?" ao lado do rótulo */
  termo?: TermoId
  /** Alternativa ao `termo`: um <InfoTip> (ou outro elemento) personalizado */
  info?: ReactNode
  /** Valor JÁ formatado (use src/lib/format.ts), ex.: "+23,45%" */
  value: ReactNode
  /** Texto pequeno abaixo do valor (ex.: "R$ 12.345,67 · 3,0 anos") */
  sublabel?: ReactNode
  /** Cor do valor: verde/vermelho só para valores positivos/negativos de verdade */
  tone?: MetricTone
  /** Comparação abaixo do valor: texto livre ou uma lista de { label, value } */
  comparison?: ReactNode | readonly MetricComparison[]
  /** Nota curta abaixo da comparação (ex.: a convenção das taxas usadas) */
  comparisonNote?: ReactNode
  /** Mostra o esqueleto de carregamento no lugar do valor */
  loading?: boolean
  /** Ícone decorativo no canto */
  icon?: ReactNode
  size?: 'md' | 'lg'
}

function isComparisonList(value: MetricCardProps['comparison']): value is readonly MetricComparison[] {
  return Array.isArray(value)
}

/**
 * Cartão de métrica: rótulo pequeno + "?" explicativo, número grande e comparação opcional.
 * O tamanho do número se adapta à largura do próprio cartão (container query),
 * então valores longos como "R$ 123.456,78" cabem mesmo em duas colunas no celular.
 * Use dentro de um grid (ex.: "grid grid-cols-2 lg:grid-cols-4") ou com largura definida:
 * por ser um contêiner de consulta, o cartão não calcula a largura a partir do conteúdo.
 */
export function MetricCard({
  label,
  termo,
  info,
  value,
  sublabel,
  tone = 'neutral',
  comparison,
  comparisonNote,
  loading = false,
  icon,
  size = 'md',
  className,
  ...props
}: MetricCardProps) {
  const labelId = useId()
  const tip = info ?? (termo ? <InfoTip termo={termo} size="sm" /> : null)

  return (
    <div
      role="group"
      aria-labelledby={labelId}
      aria-busy={loading || undefined}
      className={cn('@container flex min-w-0 flex-col rounded-xl border border-border bg-surface p-4 shadow-card sm:p-5', className)}
      {...props}
    >
      <div className="flex min-h-5 items-center gap-1.5">
        {icon && (
          <span aria-hidden="true" className="flex shrink-0 text-fg-subtle [&_svg]:size-4">
            {icon}
          </span>
        )}
        <span id={labelId} className="min-w-0 text-[0.8125rem] leading-tight font-medium text-fg-muted">
          {label}
        </span>
        {tip}
      </div>

      {loading ? (
        <div className="mt-3 flex flex-col gap-2">
          <Skeleton className={cn(size === 'lg' ? 'h-9 w-36' : 'h-7 w-28')} />
          <Skeleton className="h-3.5 w-20" />
          <span className="sr-only">Carregando…</span>
        </div>
      ) : (
        <>
          <p
            className={cn(
              // Fonte proporcional à largura do cartão (cqi = 1% da largura do contêiner), com mínimo e máximo.
              // Se ainda assim não couber (valor muito longo em cartão estreito), quebra em vez de vazar do cartão.
              'mt-2 leading-tight font-semibold tracking-tight tabular-nums [overflow-wrap:anywhere]',
              size === 'lg' ? 'text-[length:clamp(1.25rem,13cqi,2rem)]' : 'text-[length:clamp(1.0625rem,11cqi,1.625rem)]',
              toneClasses[tone],
            )}
          >
            {value}
          </p>
          {sublabel && <p className="mt-1 text-xs leading-snug text-fg-subtle tabular-nums">{sublabel}</p>}
          {comparison != null && comparison !== false && (
            <div className="mt-3 border-t border-border pt-2.5 text-xs leading-snug text-fg-muted">
              {isComparisonList(comparison) ? (
                <dl className="flex flex-col gap-1">
                  {comparison.map((c, i) => (
                    <div key={i} className="flex items-baseline justify-between gap-3">
                      <dt className="min-w-0 truncate">{c.label}</dt>
                      <dd className={cn('shrink-0 font-medium tabular-nums', toneClasses[c.tone ?? 'neutral'])}>{c.value}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                comparison
              )}
              {comparisonNote && <p className="mt-1.5 text-fg-subtle">{comparisonNote}</p>}
            </div>
          )}
        </>
      )}
    </div>
  )
}
