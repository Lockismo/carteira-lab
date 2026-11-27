/**
 * Matriz de correlação (mapa de calor) como TABELA real: acessível, com o valor
 * escrito em cada célula. Escala divergente −1 (azul) … 0 (neutro) … +1 (vermelho).
 * No celular, a tabela rola na horizontal dentro do componente (a 1ª coluna fica fixa).
 */
import { useState } from 'react'
import { formatNumber } from '../../lib/format'
import { divergingColor, DIVERGING, readableTextOn, useChartTheme } from './colors'
import { cx } from './utils'

interface Props {
  tickers: string[]
  matrix: number[][]
  className?: string
}

export function CorrelationHeatmap({ tickers, matrix, className }: Props) {
  const theme = useChartTheme()
  const [hover, setHover] = useState<{ r: number; c: number } | null>(null)

  if (tickers.length < 2) {
    return (
      <p className={cx('rounded-xl border border-dashed border-border-strong px-4 py-8 text-center text-sm text-fg-muted', className)}>
        A matriz de correlação precisa de pelo menos dois ativos de renda variável.
      </p>
    )
  }

  return (
    <div className={cx('flex flex-col gap-3', className)}>
      <div className="max-w-full overflow-x-auto">
        <table className="border-separate border-spacing-0.5 text-xs tabular-nums" aria-label="Matriz de correlação entre os ativos">
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 bg-surface">
                <span className="sr-only">Ativo</span>
              </th>
              {tickers.map((t, c) => (
                <th
                  key={t}
                  scope="col"
                  className={cx('px-1 pb-1 font-medium whitespace-nowrap text-fg-muted', hover?.c === c && 'text-fg')}
                >
                  {t}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tickers.map((rowT, r) => (
              <tr key={rowT}>
                <th
                  scope="row"
                  className={cx('sticky left-0 z-10 bg-surface pr-2 text-right font-medium whitespace-nowrap text-fg-muted', hover?.r === r && 'text-fg')}
                >
                  {rowT}
                </th>
                {tickers.map((colT, c) => {
                  const v = matrix[r]?.[c]
                  const bg = divergingColor(v ?? Number.NaN, theme)
                  const active = hover && (hover.r === r || hover.c === c)
                  return (
                    <td
                      key={colT}
                      tabIndex={0}
                      title={`${rowT} × ${colT}: ${bg ? formatNumber(v) : 'indefinida'}`}
                      aria-label={`Correlação entre ${rowT} e ${colT}: ${bg ? formatNumber(v) : 'indefinida'}`}
                      onPointerEnter={() => setHover({ r, c })}
                      onPointerLeave={() => setHover(null)}
                      onFocus={() => setHover({ r, c })}
                      onBlur={() => setHover(null)}
                      className={cx(
                        'h-10 min-w-12 rounded-md px-1.5 text-center font-medium outline-offset-1 sm:h-11 sm:min-w-14',
                        hover && !active && 'opacity-60',
                        !bg && 'bg-surface-2 text-fg-subtle',
                      )}
                      style={bg ? { backgroundColor: bg, color: readableTextOn(bg) } : undefined}
                    >
                      {bg ? formatNumber(v) : '—'}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Legenda da escala */}
      <div className="flex items-center gap-2 text-xs text-fg-muted" aria-hidden="true">
        <span>−1</span>
        <span className="h-2 w-40 rounded-full" style={{ background: `linear-gradient(90deg, ${DIVERGING[theme].join(', ')})` }} />
        <span>+1</span>
        <span className="ml-2 text-fg-subtle">azul: andam em sentidos opostos · vermelho: andam juntos</span>
      </div>
    </div>
  )
}
