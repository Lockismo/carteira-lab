/**
 * Visão geral dos resultados: resumo em uma frase, cards de métricas e avisos
 * (janela ajustada, dados em cache antigo, qualidade dos dados).
 */
import { DatabaseZap, TriangleAlert } from 'lucide-react'
import { GLOSSARIO } from '../../content/glossario'
import { annualizedVolatility, type AnalysisResult } from '../../lib/finance'
import { formatBRL, formatDate, formatMonthYear, formatNumber, formatPercent, formatPercentOfCdi } from '../../lib/format'
import type { TickerQuality } from '../../hooks/usePortfolioAnalysis'
import { Alert } from '../ui/Alert'
import { Disclosure } from '../ui/Accordion'
import { MetricCard, type MetricTone } from '../ui/MetricCard'

const tone = (v: number | null | undefined): MetricTone => (v == null || !Number.isFinite(v) || v === 0 ? 'neutral' : v > 0 ? 'positive' : 'negative')

export function ResultsSummary({ result, initialValue }: { result: AnalysisResult; initialValue: number }) {
  const m = result.metrics
  const start = result.aligned.effectiveStart
  const end = result.aligned.effectiveEnd
  const beatCdi = m.cumulativeReturn > m.cdiCumulative
  const beatIbov = m.cumulativeReturn > m.benchmarkCumulative
  return (
    <div className="rounded-xl border border-border bg-surface p-5 shadow-card sm:p-6">
      <p className="text-sm text-fg-muted">
        {formatBRL(initialValue)} investidos em {formatDate(start)} teriam virado
      </p>
      <p className="mt-1 text-3xl font-semibold tracking-tight text-fg tabular-nums sm:text-4xl">{formatBRL(m.finalValue)}</p>
      <p className="mt-2 text-sm text-fg-muted">
        em {formatDate(end)} ({formatNumber(m.years, 1)} {m.years >= 1.95 ? 'anos' : 'ano'}):{' '}
        <span className={tone(m.cumulativeReturn) === 'negative' ? 'font-semibold text-negative' : 'font-semibold text-positive'}>
          {formatPercent(m.cumulativeReturn, 2, true)}
        </span>
        , {beatCdi ? 'acima' : 'abaixo'} do CDI ({formatPercent(m.cdiCumulative, 1, true)}) e {beatIbov ? 'acima' : 'abaixo'} do Ibovespa (
        {formatPercent(m.benchmarkCumulative, 1, true)}).
      </p>
    </div>
  )
}

export function MetricsGrid({ result }: { result: AnalysisResult }) {
  const m = result.metrics
  const dd = m.drawdown
  const ibovVol = annualizedVolatility(result.aligned.benchmarkReturns)
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <MetricCard
        label="Retorno acumulado"
        termo="retornoAcumulado"
        value={formatPercent(m.cumulativeReturn, 2, true)}
        tone={tone(m.cumulativeReturn)}
        comparison={[
          { label: 'CDI', value: formatPercent(m.cdiCumulative, 1, true) },
          { label: 'Ibovespa', value: formatPercent(m.benchmarkCumulative, 1, true) },
        ]}
      />
      <MetricCard
        label="Retorno anualizado"
        termo="retornoAnualizado"
        value={formatPercent(m.annualizedReturn, 2, true)}
        tone={tone(m.annualizedReturn)}
        sublabel="ao ano · juros compostos"
        comparison={[
          { label: 'CDI', value: formatPercent(m.cdiAnnualized, 1) },
          { label: 'Ibovespa', value: formatPercent(m.benchmarkAnnualized, 1) },
        ]}
      />
      <MetricCard
        label="Volatilidade"
        termo="volatilidade"
        value={formatPercent(m.annualizedVolatility, 2)}
        sublabel="ao ano"
        comparison={[{ label: 'Ibovespa', value: formatPercent(ibovVol, 1) }]}
      />
      <MetricCard
        label="Índice de Sharpe"
        termo="sharpe"
        value={formatNumber(m.sharpe)}
        tone={tone(m.sharpe)}
        sublabel={m.sharpe === null ? 'indefinido (sem risco)' : m.sharpe >= 1 ? 'bom retorno por risco' : m.sharpe > 0 ? 'acima do CDI' : 'abaixo do CDI'}
        comparison={[
          { label: 'Retorno médio', value: formatPercent(m.meanAnnualReturn, 1) },
          { label: 'CDI médio', value: formatPercent(m.cdiMeanAnnual, 1) },
        ]}
        comparisonNote="média diária × 252, sem compor"
      />
      <MetricCard
        label="Drawdown máximo"
        termo="drawdownMaximo"
        value={formatPercent(dd.maxDrawdown, 2)}
        tone={dd.maxDrawdown < 0 ? 'negative' : 'neutral'}
        sublabel={dd.maxDrawdown < 0 ? `${formatDate(dd.peakDate)} → ${formatDate(dd.troughDate)}` : 'sem quedas no período'}
        comparison={
          dd.maxDrawdown < 0
            ? dd.recoveryDate
              ? `Recuperado em ${formatDate(dd.recoveryDate)} (${dd.recoveryDays} pregões)`
              : 'Ainda não recuperado'
            : undefined
        }
      />
      <MetricCard
        label="Beta (vs. Ibovespa)"
        termo="beta"
        value={formatNumber(m.beta)}
        sublabel={m.beta === null ? undefined : m.beta < 0.5 ? 'pouco sensível à bolsa' : m.beta <= 1.1 ? 'acompanha a bolsa' : 'mais sensível que a bolsa'}
      />
      <MetricCard label="% do CDI" termo="percentualCdi" value={formatPercentOfCdi(m.percentOfCdi)} tone={m.percentOfCdi == null ? 'neutral' : m.percentOfCdi >= 1 ? 'positive' : 'negative'} />
      <MetricCard
        label="Retorno real (acima do IPCA)"
        termo="retornoReal"
        value={m.realReturn ? formatPercent(m.realReturn.annualized, 2, true) : '—'}
        tone={tone(m.realReturn?.annualized)}
        sublabel={m.realReturn ? `ao ano · juros compostos · IPCA até ${formatMonthYear(m.realReturn.until)}` : 'IPCA indisponível'}
        comparison={m.realReturn ? [{ label: 'IPCA no período', value: formatPercent(m.realReturn.ipcaCumulative, 1) }] : undefined}
      />
    </div>
  )
}

const ISSUE_LABEL: Record<string, string> = {
  'pico-corrigido': 'Pico corrigido',
  'dados-congelados': 'Preço congelado',
  'lacuna-preenchida': 'Lacuna preenchida',
  'provento-descartado': 'Provento descartado',
  'movimento-extremo': 'Movimento extremo',
}

export function DataNotices({
  result,
  quality,
  staleTickers,
  notices,
}: {
  result: AnalysisResult
  quality: TickerQuality[]
  staleTickers: string[]
  notices: string[]
}) {
  const relevantWarnings = result.warnings
  const frozen = quality.filter((q) => q.issues.some((i) => i.type === 'dados-congelados'))
  const total = quality.reduce((a, q) => a + q.issues.length, 0)
  if (relevantWarnings.length === 0 && total === 0 && staleTickers.length === 0 && notices.length === 0) return null
  return (
    <div className="flex flex-col gap-3">
      {staleTickers.length > 0 && (
        <Alert variant="warning" title="Usando dados salvos neste navegador">
          A fonte de preços não respondeu agora. Para {staleTickers.join(', ')} mostramos a última cópia guardada, que pode estar desatualizada.
        </Alert>
      )}
      {relevantWarnings.map((w, i) => (
        <Alert key={i} variant="info">
          {w.message}
        </Alert>
      ))}
      {notices.map((n) => (
        <Alert key={n} variant="info">
          {n}
        </Alert>
      ))}
      {frozen.length > 0 && (
        <Alert variant="warning" icon={<TriangleAlert />} title="Preços congelados na fonte">
          {frozen.map((q) => q.ticker).join(', ')} {frozen.length === 1 ? 'tem' : 'têm'} períodos com preço parado e sem negócios na fonte de
          dados. Nesses dias o retorno aparece como zero e os resultados podem estar distorcidos.
        </Alert>
      )}
      {total > 0 && (
        <Disclosure
          icon={<DatabaseZap aria-hidden="true" />}
          title={`Qualidade dos dados: ${total} ${total === 1 ? 'ocorrência tratada' : 'ocorrências tratadas'} no período`}
          subtitle="Checagens automáticas da fonte de preços (toque para ver)"
        >
          <p className="mb-3 text-sm text-fg-muted">{GLOSSARIO.qualidadeDados.resumo}</p>
          <ul className="flex flex-col gap-2 text-sm">
            {quality.flatMap((q) =>
              q.issues.map((issue, i) => (
                <li key={`${q.ticker}-${i}`} className="rounded-lg bg-surface-2 px-3 py-2">
                  <span className="font-semibold text-fg">{q.ticker}</span>
                  <span className="text-fg-subtle"> · {ISSUE_LABEL[issue.type] ?? issue.type}</span>
                  <p className="mt-0.5 text-fg-muted">{issue.message}</p>
                </li>
              )),
            )}
          </ul>
        </Disclosure>
      )}
    </div>
  )
}
