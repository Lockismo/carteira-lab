/**
 * Fronteira eficiente: risco (x) × retorno médio histórico (y) das 10.000 carteiras sorteadas.
 * Retorno, CDI e Sharpe desta tela estão em média diária × 252 (aritmético); a legenda
 * diz isso e mostra o CDI composto da Visão geral ao lado, para as duas telas baterem.
 *
 * - A nuvem é desenhada num <canvas> (10 mil pontos em SVG travariam o celular),
 *   colorida pelo Sharpe numa rampa sequencial de um só matiz.
 * - Por cima, em SVG: eixos, a linha do mercado de capitais (do CDI até a carteira de
 *   máximo Sharpe), cada ativo isolado e os três destaques — sua carteira, máximo Sharpe
 *   e mínima variância — com tooltip (mouse, toque e teclado).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { formatNumber, formatPercent } from '../../lib/format'
import { InfoTip } from '../ui/InfoTip'
import type { FrontierPortfolio, FrontierResult } from '../../lib/finance/types'
import { ChartEmpty } from './ChartEmpty'
import { ChartLegend } from './ChartLegend'
import { ChartTooltip } from './ChartTooltip'
import { CHART_VARS, SEQUENTIAL, sequentialColor, useChartTheme } from './colors'
import { useElementSize } from './useElementSize'
import { cx, linearScale, niceTicks, quantileSorted, starPath } from './utils'

interface Props {
  result: FrontierResult
  height?: number
  className?: string
}

type HighlightKey = 'user' | 'maxSharpe' | 'minVariance'

const HIGHLIGHTS: { key: HighlightKey; label: string; color: string; mark: 'dot' | 'star' | 'diamond' }[] = [
  { key: 'user', label: 'Sua carteira', color: CHART_VARS.user, mark: 'dot' },
  { key: 'maxSharpe', label: 'Máximo Sharpe', color: CHART_VARS.maxSharpe, mark: 'star' },
  { key: 'minVariance', label: 'Mínima variância', color: CHART_VARS.minVariance, mark: 'diamond' },
]

const M = { top: 14, right: 16, bottom: 40, left: 52 }

export function FrontierChart({ result, height = 380, className }: Props) {
  const [ref, size] = useElementSize<HTMLDivElement>()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const theme = useChartTheme()
  const [hover, setHover] = useState<{ key: string; x: number; y: number } | null>(null)
  const width = size.width

  // Domínio dos eixos: nuvem + ativos + destaques, com folga
  const scales = useMemo(() => {
    let x0 = Infinity
    let x1 = -Infinity
    let y0 = Infinity
    let y1 = -Infinity
    const add = (x: number, y: number) => {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
    }
    for (let i = 0; i < result.risk.length; i++) add(result.risk[i], result.ret[i])
    for (const a of result.assets) add(a.risk, a.ret)
    add(result.user.risk, result.user.ret)
    const xs = niceTicks(Math.max(0, x0 - (x1 - x0) * 0.04), x1 + (x1 - x0) * 0.04, width < 480 ? 4 : 6)
    const ys = niceTicks(y0 - (y1 - y0) * 0.06, y1 + (y1 - y0) * 0.06, 5)
    const plotW = Math.max(10, width - M.left - M.right)
    const plotH = Math.max(10, height - M.top - M.bottom)
    return {
      xs,
      ys,
      plotW,
      plotH,
      x: linearScale(xs.min, xs.max, M.left, M.left + plotW),
      y: linearScale(ys.min, ys.max, M.top + plotH, M.top),
    }
  }, [result, width, height])

  // Faixa de Sharpe para a cor (percentis 5–95%: um outlier não "lava" a escala)
  const sharpeRange = useMemo(() => {
    const finite = Array.from(result.sharpe).filter(Number.isFinite).sort((a, b) => a - b)
    if (finite.length === 0) return null
    return { lo: quantileSorted(finite, 0.05), hi: quantileSorted(finite, 0.95) }
  }, [result])

  // Desenha a nuvem no canvas (nítido em telas retina)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || width <= 0) return
    const dpr = window.devicePixelRatio || 1
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, height)
    const r = width < 480 ? 1.6 : 2
    const span = sharpeRange && sharpeRange.hi > sharpeRange.lo ? sharpeRange.hi - sharpeRange.lo : 1
    // Agrupa por cor (7 tons) para desenhar com poucas trocas de fillStyle
    const buckets = SEQUENTIAL[theme].length
    const paths = Array.from({ length: buckets }, () => new Path2D())
    for (let i = 0; i < result.risk.length; i++) {
      const s = result.sharpe[i]
      const t = sharpeRange && Number.isFinite(s) ? Math.min(1, Math.max(0, (s - sharpeRange.lo) / span)) : 0
      const b = Math.min(buckets - 1, Math.floor(t * buckets))
      const px = scales.x(result.risk[i])
      const py = scales.y(result.ret[i])
      paths[b].moveTo(px + r, py)
      paths[b].arc(px, py, r, 0, Math.PI * 2)
    }
    ctx.globalAlpha = 0.75
    paths.forEach((p, b) => {
      ctx.fillStyle = sequentialColor((b + 0.5) / buckets, theme)
      ctx.fill(p)
    })
  }, [result, scales, width, height, theme, sharpeRange])

  if (result.risk.length === 0 && result.assets.length === 0) return <ChartEmpty height={height} className={className} />

  const points: Record<HighlightKey, FrontierPortfolio> = {
    user: result.user,
    maxSharpe: result.maxSharpe,
    minVariance: result.minVariance,
  }

  // Linha do mercado de capitais: de (0, rf) passando pela carteira de máximo Sharpe
  const ms = result.maxSharpe
  const cml =
    ms.risk > 0
      ? (() => {
          const slope = (ms.ret - result.riskFree) / ms.risk
          const xEnd = scales.xs.max
          return { x1: scales.x(Math.max(scales.xs.min, 0)), y1: scales.y(result.riskFree + slope * Math.max(scales.xs.min, 0)), x2: scales.x(xEnd), y2: scales.y(result.riskFree + slope * xEnd) }
        })()
      : null

  const hovered = hover
    ? hover.key.startsWith('asset:')
      ? (() => {
          const a = result.assets.find((x) => `asset:${x.ticker}` === hover.key)
          return a ? { title: a.ticker === 'CDI' ? 'Renda fixa (CDI)' : a.ticker, risk: a.risk, ret: a.ret, sharpe: a.risk > 0 ? (a.ret - result.riskFree) / a.risk : null } : null
        })()
      : (() => {
          const k = hover.key as HighlightKey
          const p = points[k]
          return { title: HIGHLIGHTS.find((h) => h.key === k)!.label, risk: p.risk, ret: p.ret, sharpe: p.sharpe }
        })()
    : null

  const show = (key: string, x: number, y: number) => setHover({ key, x, y })
  const markerProps = (key: string, x: number, y: number, label: string) => ({
    tabIndex: 0,
    role: 'button' as const,
    'aria-label': label,
    onPointerEnter: () => show(key, x, y),
    onPointerLeave: () => setHover(null),
    onFocus: () => show(key, x, y),
    onBlur: () => setHover(null),
    onClick: () => show(key, x, y),
    style: { cursor: 'pointer', outline: 'none' },
  })

  const describe = (p: { risk: number; ret: number; sharpe: number | null }) =>
    `retorno médio histórico ${formatPercent(p.ret, 1)}, volatilidade ${formatPercent(p.risk, 1)}, Sharpe ${formatNumber(p.sharpe)}`

  return (
    <div className={cx('chart-root flex flex-col gap-2', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ChartLegend
          items={[
            ...HIGHLIGHTS.map((h) => ({ key: h.key, label: h.label, color: h.color, mark: h.mark, strong: h.key === 'user' })),
            { key: 'asset', label: 'Ativo isolado', color: CHART_VARS.asset, mark: 'dot' as const },
          ]}
        />
        <div className="flex items-center gap-2 px-2 text-xs text-fg-muted" aria-hidden="true">
          <span>Sharpe baixo</span>
          <span className="h-2 w-16 rounded-full" style={{ background: `linear-gradient(90deg, ${SEQUENTIAL[theme].join(', ')})` }} />
          <span>alto</span>
        </div>
      </div>

      <div ref={ref} className="relative w-full min-w-0" style={{ height }}>
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-hidden="true" />
        {width > 0 && (
          <svg
            width={width}
            height={height}
            className="absolute inset-0"
            role="img"
            aria-label={`Fronteira eficiente com ${result.samples.toLocaleString('pt-BR')} carteiras simuladas. Sua carteira: ${describe(result.user)}. Máximo Sharpe: ${describe(result.maxSharpe)}. Mínima variância: ${describe(result.minVariance)}.`}
          >
            {/* Grade e eixos */}
            {scales.ys.ticks.map((v) => (
              <g key={`y${v}`}>
                <line x1={M.left} x2={M.left + scales.plotW} y1={scales.y(v)} y2={scales.y(v)} stroke={CHART_VARS.grid} />
                <text x={M.left - 8} y={scales.y(v)} dy="0.32em" textAnchor="end" fontSize={11} fill={CHART_VARS.textSubtle} className="tabular">
                  {formatPercent(v, 0)}
                </text>
              </g>
            ))}
            {scales.xs.ticks.map((v) => (
              <text key={`x${v}`} x={scales.x(v)} y={M.top + scales.plotH + 16} textAnchor="middle" fontSize={11} fill={CHART_VARS.textSubtle} className="tabular">
                {formatPercent(v, 0)}
              </text>
            ))}
            <line x1={M.left} x2={M.left + scales.plotW} y1={M.top + scales.plotH} y2={M.top + scales.plotH} stroke={CHART_VARS.axis} />
            <text x={M.left + scales.plotW / 2} y={height - 4} textAnchor="middle" fontSize={11} fill={CHART_VARS.textMuted}>
              Volatilidade (risco, % a.a.)
            </text>
            <text transform={`translate(12 ${M.top + scales.plotH / 2}) rotate(-90)`} textAnchor="middle" fontSize={11} fill={CHART_VARS.textMuted}>
              Retorno médio histórico (% a.a.)
            </text>

            <clipPath id="frontier-plot">
              <rect x={M.left} y={M.top} width={scales.plotW} height={scales.plotH} />
            </clipPath>
            {cml && (
              <line {...cml} stroke={CHART_VARS.maxSharpe} strokeWidth={1.5} strokeDasharray="5 4" clipPath="url(#frontier-plot)" opacity={0.8} />
            )}

            {/* Ativos isolados */}
            {result.assets.map((a) => {
              const x = scales.x(a.risk)
              const y = scales.y(a.ret)
              const name = a.ticker === 'CDI' ? 'CDI' : a.ticker
              return (
                <g key={a.ticker} {...markerProps(`asset:${a.ticker}`, x, y, `${name}: ${describe({ ...a, sharpe: null })}`)}>
                  <circle cx={x} cy={y} r={10} fill="transparent" />
                  <circle cx={x} cy={y} r={4} fill={CHART_VARS.asset} stroke={CHART_VARS.surface} strokeWidth={2} />
                  <text x={x + 7} y={y - 7} fontSize={11} fontWeight={500} fill={CHART_VARS.textMuted} className="chart-halo">
                    {name}
                  </text>
                </g>
              )
            })}

            {/* Destaques */}
            {HIGHLIGHTS.map((h) => {
              const p = points[h.key]
              const x = scales.x(p.risk)
              const y = scales.y(p.ret)
              return (
                <g key={h.key} {...markerProps(h.key, x, y, `${h.label}: ${describe(p)}`)}>
                  <circle cx={x} cy={y} r={14} fill="transparent" />
                  {h.mark === 'star' ? (
                    <path d={starPath(9, 4)} transform={`translate(${x} ${y})`} fill={h.color} stroke={CHART_VARS.surface} strokeWidth={2} />
                  ) : h.mark === 'diamond' ? (
                    <rect x={x - 6} y={y - 6} width={12} height={12} transform={`rotate(45 ${x} ${y})`} fill={h.color} stroke={CHART_VARS.surface} strokeWidth={2} />
                  ) : (
                    <circle cx={x} cy={y} r={7} fill={h.color} stroke={CHART_VARS.surface} strokeWidth={2.5} />
                  )}
                </g>
              )
            })}
          </svg>
        )}

        {hover && hovered && (
          <div
            // w-max: perto da borda direita o bloco absoluto encolheria e cortaria "Retorno médio histórico"
            className="pointer-events-none absolute z-10 w-max"
            style={{
              left: Math.min(Math.max(8, hover.x + 14), Math.max(8, width - 236)),
              top: Math.max(4, hover.y - 90),
            }}
          >
            <ChartTooltip
              title={hovered.title}
              rows={[
                { key: 'r', label: 'Retorno médio histórico', value: formatPercent(hovered.ret, 1), color: CHART_VARS.text },
                { key: 'v', label: 'Volatilidade', value: formatPercent(hovered.risk, 1), color: CHART_VARS.text },
                { key: 's', label: 'Sharpe', value: formatNumber(hovered.sharpe), color: CHART_VARS.text },
              ]}
            />
          </div>
        )}
      </div>
      <p className="text-xs text-fg-subtle">
        Cada ponto é uma carteira com os mesmos ativos e pesos sorteados. A linha tracejada parte do CDI e passa pela carteira de máximo Sharpe.
      </p>
      <p className="text-xs text-fg-subtle">
        <strong className="font-medium text-fg-muted">Taxas desta tela:</strong> retorno, CDI e Sharpe usam a média dos retornos diários × 252,
        sem juros compostos <InfoTip termo="retornoMedioHistorico" size="sm" />. Nessa conta o CDI rendeu {formatPercent(result.riskFree, 1)} a.a.
        {result.riskFreeCompound !== null && (
          <>
            {' '}
            (composto, como no retorno anualizado da Visão geral: {formatPercent(result.riskFreeCompound, 1)} a.a.)
          </>
        )}
        .
      </p>
    </div>
  )
}
