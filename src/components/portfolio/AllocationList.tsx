/**
 * Lista de ativos da carteira com o peso (%) de cada um, a soma e atalhos
 * ("Distribuir igualmente", "Ajustar para 100%").
 */
import { CircleAlert, Landmark, Scale, Trash2, Wand2 } from 'lucide-react'
import { ASSET_KIND_LABEL } from '../../content/labels'
import { formatPercent } from '../../lib/format'
import { WEIGHT_TOLERANCE, sumWeights } from '../../state/portfolio'
import { CDI_TICKER, type PortfolioItem } from '../../types'
import { Badge } from '../ui/Badge'
import { Button, IconButton } from '../ui/Button'
import { cn } from '../ui/cn'
import { PercentInput } from '../ui/NumericInput'

interface AllocationListProps {
  items: PortfolioItem[]
  /** Mensagens de erro por ticker (ex.: ativo não encontrado na fonte de dados) */
  errorsByTicker?: Record<string, string>
  /** Cor de cada ticker no gráfico de composição (opcional) */
  colorByTicker?: Record<string, string>
  onWeightChange: (ticker: string, weight: number) => void
  onRemove: (ticker: string) => void
  onEqualize: () => void
  onNormalize: () => void
}

export function AllocationList({
  items,
  errorsByTicker = {},
  colorByTicker = {},
  onWeightChange,
  onRemove,
  onEqualize,
  onNormalize,
}: AllocationListProps) {
  const sum = sumWeights(items)
  const complete = Math.abs(sum - 1) <= WEIGHT_TOLERANCE
  const over = sum > 1 + WEIGHT_TOLERANCE

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border-strong px-4 py-8 text-center">
        <p className="font-medium text-fg">Sua carteira está vazia</p>
        <p className="mt-1 text-sm text-fg-muted">Busque um ativo acima, adicione renda fixa ou escolha uma carteira de exemplo.</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col divide-y divide-border rounded-xl border border-border" aria-label="Ativos da carteira">
        {items.map((item) => {
          const { ticker, name, kind } = item.asset
          const error = errorsByTicker[ticker]
          const isCdi = ticker === CDI_TICKER
          return (
            <li key={ticker} className={cn('flex flex-col gap-1 px-3 py-2.5', error && 'bg-negative-soft/60')}>
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="h-8 w-1 shrink-0 rounded-full bg-border-strong"
                  style={colorByTicker[ticker] ? { backgroundColor: colorByTicker[ticker] } : undefined}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    {isCdi && <Landmark className="size-4 shrink-0 text-fg-muted" aria-hidden="true" />}
                    <span className="truncate font-semibold text-fg">{isCdi ? 'Renda fixa' : ticker}</span>
                    {!isCdi && (
                      <Badge tone="neutral" className="hidden sm:inline-flex">
                        {ASSET_KIND_LABEL[kind]}
                      </Badge>
                    )}
                  </div>
                  <p className="truncate text-xs text-fg-muted">{isCdi ? 'Pós-fixada, rende 100% do CDI' : name}</p>
                </div>
                {/* Largura fixa num contêiner próprio: o campo em si usa w-full */}
                <div className="w-24 shrink-0 sm:w-28">
                  <PercentInput
                    value={item.weight}
                    onValueChange={(v) => onWeightChange(ticker, v ?? 0)}
                    decimals={2}
                    min={0}
                    max={1}
                    step={1}
                    aria-label={`Peso de ${isCdi ? 'renda fixa (CDI)' : ticker}`}
                    invalid={!!error}
                  />
                </div>
                <IconButton
                  aria-label={`Remover ${isCdi ? 'renda fixa (CDI)' : ticker}`}
                  icon={<Trash2 />}
                  size="sm"
                  onClick={() => onRemove(ticker)}
                />
              </div>
              {error && (
                <p className="flex items-start gap-1.5 pl-4 text-xs text-negative" role="alert">
                  <CircleAlert className="mt-px size-3.5 shrink-0" aria-hidden="true" />
                  {error}
                </p>
              )}
            </li>
          )
        })}
      </ul>

      {/* Soma dos pesos: precisa ser exatamente 100% */}
      <div className="flex flex-col gap-2" aria-live="polite">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="text-fg-muted">Soma dos pesos</span>
          <span className={cn('font-semibold tabular-nums', complete ? 'text-positive' : 'text-warning')}>
            {formatPercent(sum)} {complete ? '✓' : 'de 100%'}
          </span>
        </div>
        <div
          className="h-2 overflow-hidden rounded-full bg-surface-3"
          role="progressbar"
          aria-label="Soma dos pesos da carteira"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(sum * 10000) / 100}
          aria-valuetext={`${formatPercent(sum)} de 100%`}
        >
          <div
            className={cn('h-full rounded-full transition-[width] duration-300', complete ? 'bg-positive' : over ? 'bg-negative' : 'bg-warning')}
            style={{ width: `${Math.min(100, sum * 100)}%` }}
          />
        </div>
        {!complete && (
          <p className="text-xs text-fg-muted">
            {over ? `Os pesos passam de 100% em ${formatPercent(sum - 1)}.` : `Faltam ${formatPercent(1 - sum)} para 100%.`} Ajuste os pesos ou use os atalhos abaixo.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" leftIcon={<Scale />} onClick={onEqualize}>
            Distribuir igualmente
          </Button>
          {!complete && sum > 0 && (
            <Button variant="secondary" size="sm" leftIcon={<Wand2 />} onClick={onNormalize}>
              Ajustar para 100%
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
