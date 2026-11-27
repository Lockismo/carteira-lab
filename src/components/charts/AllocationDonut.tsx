/**
 * Composição da carteira (pesos-alvo) em rosca. Cores categóricas em ordem FIXA por
 * posição do ativo na carteira; acima de 10 ativos, o excedente vira "Outros".
 */
import { Cell, Pie, PieChart } from 'recharts'
import { formatPercent } from '../../lib/format'
import { CATEGORICAL_COUNT, CHART_VARS, categoricalVar } from './colors'
import { cx } from './utils'

export interface AllocationItem {
  ticker: string
  weight: number
}

/** Cor de cada ticker (usada também na lista de pesos, para ligar visualmente as duas). */
export function allocationColors(items: AllocationItem[]): Record<string, string> {
  const out: Record<string, string> = {}
  items.forEach((it, i) => {
    out[it.ticker] = i < CATEGORICAL_COUNT ? categoricalVar(i) : CHART_VARS.catOther
  })
  return out
}

export function AllocationDonut({ items, size = 152, className }: { items: AllocationItem[]; size?: number; className?: string }) {
  const colors = allocationColors(items)
  const positive = items.filter((i) => i.weight > 0)
  const sum = positive.reduce((a, b) => a + b.weight, 0)
  const data = positive.map((i) => ({ name: i.ticker, value: i.weight, color: colors[i.ticker] }))
  // Parte não alocada (soma < 100%) aparece em cinza, para a rosca não "mentir"
  if (sum < 0.9999) data.push({ name: 'Não alocado', value: 1 - sum, color: CHART_VARS.unallocated })

  return (
    <div className={cx('relative shrink-0', className)} style={{ width: size, height: size }}>
      <PieChart width={size} height={size}>
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          innerRadius={size * 0.34}
          outerRadius={size / 2 - 2}
          startAngle={90}
          endAngle={-270}
          stroke={CHART_VARS.surface}
          strokeWidth={2}
          isAnimationActive={false}
        >
          {data.map((d) => (
            <Cell key={d.name} fill={d.color} />
          ))}
        </Pie>
      </PieChart>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-lg leading-none font-semibold text-fg tabular-nums">{items.length}</span>
        <span className="text-[11px] text-fg-muted">{items.length === 1 ? 'ativo' : 'ativos'}</span>
      </div>
      <span className="sr-only">
        Composição: {items.map((i) => `${i.ticker} ${formatPercent(i.weight, 1)}`).join(', ')}
      </span>
    </div>
  )
}
