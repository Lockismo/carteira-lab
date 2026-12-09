/**
 * Painéis das abas "Fronteira eficiente" e "Rebalanceamento".
 */
import { Check, Sparkles } from 'lucide-react'
import { REBALANCE_LABEL } from '../../content/labels'
import type { AnalysisResult, FrontierPortfolio, FrontierResult } from '../../lib/finance'
import { formatBRL, formatNumber, formatPercent } from '../../lib/format'
import type { FrontierState } from '../../hooks/usePortfolioAnalysis'
import { CDI_TICKER, type RebalanceFrequency } from '../../types'
import { FrontierChart, RebalanceChart } from '../charts'
import { Button } from '../ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/Card'
import { cn } from '../ui/cn'
import { InfoTip } from '../ui/InfoTip'
import { Skeleton } from '../ui/Skeleton'
import { Spinner } from '../ui/Spinner'

const tickerLabel = (t: string) => (t === CDI_TICKER ? 'Renda fixa (CDI)' : t)

function OptimalCard({
  title,
  termo,
  portfolio,
  tickers,
  userWeights,
  onApply,
}: {
  title: string
  termo: 'maximoSharpe' | 'minimaVariancia'
  portfolio: FrontierPortfolio
  tickers: string[]
  userWeights: number[]
  onApply: (weights: Record<string, number>) => void
}) {
  const rows = tickers.map((t, i) => ({ t, w: portfolio.weights[i], u: userWeights[i] })).sort((a, b) => b.w - a.w)
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {title} <InfoTip termo={termo} size="sm" />
        </CardTitle>
        <CardDescription className="tabular-nums">
          Retorno médio histórico {formatPercent(portfolio.ret, 1)} · volatilidade {formatPercent(portfolio.risk, 1)} · Sharpe {formatNumber(portfolio.sharpe)}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <table className="w-full text-sm tabular-nums">
          <thead>
            <tr className="text-xs text-fg-subtle">
              <th className="pb-1 text-left font-medium">Ativo</th>
              <th className="pb-1 text-right font-medium">Sugerido</th>
              <th className="pb-1 text-right font-medium">Atual</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.t} className="border-t border-border">
                <td className="py-1.5 font-medium text-fg">{tickerLabel(r.t)}</td>
                <td className="py-1.5 text-right font-semibold text-fg">{formatPercent(r.w, 1)}</td>
                <td className="py-1.5 text-right text-fg-muted">{formatPercent(r.u, 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Button
          variant="secondary"
          leftIcon={<Sparkles />}
          onClick={() => onApply(Object.fromEntries(tickers.map((t, i) => [t, portfolio.weights[i]])))}
        >
          Aplicar estes pesos
        </Button>
      </CardContent>
    </Card>
  )
}

export function FrontierPanel({
  frontier,
  onApplyWeights,
}: {
  frontier: FrontierState
  onApplyWeights: (weights: Record<string, number>) => void
}) {
  const r: FrontierResult | null = frontier.result
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader
          actions={frontier.status === 'loading' && r ? <Spinner size="sm" label="Recalculando a fronteira…" /> : undefined}
        >
          <CardTitle as="h2">
            Fronteira eficiente <InfoTip termo="fronteiraEficiente" size="sm" />
          </CardTitle>
          <CardDescription>
            10.000 carteiras com os mesmos ativos e pesos sorteados. Quanto mais para cima e para a esquerda, melhor a relação retorno × risco.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {frontier.status === 'error' ? (
            <p className="text-sm text-negative">{frontier.error}</p>
          ) : r ? (
            <FrontierChart result={r} />
          ) : (
            <div className="flex flex-col gap-3" aria-busy="true">
              <Skeleton className="h-[380px] w-full" />
              <span className="sr-only">Calculando a fronteira eficiente…</span>
            </div>
          )}
        </CardContent>
      </Card>
      {r && r.tickers.length > 1 && (
        <div className="grid gap-4 md:grid-cols-2">
          <OptimalCard title="Máximo Sharpe" termo="maximoSharpe" portfolio={r.maxSharpe} tickers={r.tickers} userWeights={r.user.weights} onApply={onApplyWeights} />
          <OptimalCard
            title="Mínima variância"
            termo="minimaVariancia"
            portfolio={r.minVariance}
            tickers={r.tickers}
            userWeights={r.user.weights}
            onApply={onApplyWeights}
          />
        </div>
      )}
      {r && r.tickers.length === 1 && (
        <p className="text-sm text-fg-muted">Com um único ativo não há combinações a comparar: adicione outros ativos para ver a fronteira.</p>
      )}
    </div>
  )
}

export function RebalancePanel({
  result,
  selected,
  onSelect,
}: {
  result: AnalysisResult
  selected: RebalanceFrequency
  onSelect: (f: RebalanceFrequency) => void
}) {
  const comp = result.rebalanceComparison
  const dates = result.aligned.dates
  const data = dates.map((date, i) => {
    const row: { date: string; nenhum: number; mensal: number; trimestral: number; anual: number } = { date, nenhum: 0, mensal: 0, trimestral: 0, anual: 0 }
    for (const c of comp) row[c.frequency] = c.simulation.wealth[i]
    return row
  })
  const best = comp.reduce((a, b) => ((b.metrics.sharpe ?? -Infinity) > (a.metrics.sharpe ?? -Infinity) ? b : a))
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle as="h2">
            Com e sem rebalanceamento <InfoTip termo="rebalanceamento" size="sm" />
          </CardTitle>
          <CardDescription>A mesma carteira e o mesmo período, mudando só a regra de voltar aos pesos-alvo.</CardDescription>
        </CardHeader>
        <CardContent>
          <RebalanceChart data={data} />
        </CardContent>
      </Card>
      <Card>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-sm tabular-nums [&_td]:px-2 [&_th]:px-2 [&_td:first-child]:pl-0 [&_th:first-child]:pl-0">
            <thead>
              <tr className="text-left text-xs text-fg-subtle">
                <th className="pb-2 font-medium">Regra</th>
                <th className="pb-2 text-right font-medium">Valor final</th>
                <th className="pb-2 text-right font-medium">Retorno a.a. (composto)</th>
                <th className="pb-2 text-right font-medium">Volatilidade</th>
                <th className="pb-2 text-right font-medium">Sharpe</th>
                <th className="pb-2 text-right font-medium">Drawdown máx.</th>
                <th className="pb-2 text-right font-medium">Rebalanceamentos</th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody>
              {comp.map((c) => {
                const active = c.frequency === selected
                return (
                  <tr key={c.frequency} className={cn('border-t border-border', active && 'bg-brand-soft/60')}>
                    <td className="py-2.5 pr-2 font-medium text-fg">
                      {REBALANCE_LABEL[c.frequency]}
                      {c === best && <span className="ml-2 text-xs font-normal text-positive">melhor Sharpe</span>}
                    </td>
                    <td className="py-2.5 text-right">{formatBRL(c.metrics.finalValue)}</td>
                    <td className="py-2.5 text-right">{formatPercent(c.metrics.annualizedReturn, 2)}</td>
                    <td className="py-2.5 text-right">{formatPercent(c.metrics.annualizedVolatility, 2)}</td>
                    <td className="py-2.5 text-right">{formatNumber(c.metrics.sharpe)}</td>
                    <td className="py-2.5 text-right">{formatPercent(c.metrics.drawdown.maxDrawdown, 1)}</td>
                    <td className="py-2.5 text-right">{c.simulation.rebalanceDates.length}</td>
                    <td className="py-2.5 pl-3 text-right">
                      {active ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-brand">
                          <Check className="size-3.5" aria-hidden="true" /> em uso
                        </span>
                      ) : (
                        <Button size="sm" variant="ghost" onClick={() => onSelect(c.frequency)}>
                          Usar
                        </Button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-fg-subtle">
            Retorno a.a. composto, como no card de retorno anualizado. O Sharpe usa médias diárias × 252 (sem compor), como na Visão geral e na
            fronteira eficiente. Sem custos de corretagem nem impostos sobre as vendas do rebalanceamento.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
