/**
 * Liga a carteira montada pelo usuário aos dados (API de preços, Banco Central)
 * e ao motor de cálculo. Devolve tudo o que a página do simulador precisa exibir.
 *
 * Fluxo:
 * 1. Ibovespa (calendário de pregões) + preços de cada ativo, em paralelo e com cache
 *    (TanStack Query em memória + IndexedDB na camada de dados).
 * 2. Com o calendário, resolve a janela (1/3/5 anos ou personalizada).
 * 3. CDI e IPCA da janela, direto do Banco Central.
 * 4. runAnalysis (síncrono, poucos milissegundos) e a fronteira eficiente num Web Worker.
 *
 * Se a carteira editada estiver inválida (ex.: pesos somando 90%), os resultados
 * continuam mostrando a última carteira válida (isOutdated = true).
 */
import { useQueries, useQuery } from '@tanstack/react-query'
import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { fetchBenchmark, fetchCdiDaily, fetchIpcaMonthly, fetchPriceSeries, toUserMessage } from '../lib/data'
import { resolvePeriod, runAnalysis, runFrontier, type AnalysisResult, type FrontierResult, type PeriodRange } from '../lib/finance'
import { marketTickers, sumWeights, validatePortfolio, type PortfolioState } from '../state/portfolio'
import type { ISODate, PriceSeries, QualityIssue } from '../types'

export interface AnalysisError {
  ticker?: string
  message: string
}

export interface TickerQuality {
  ticker: string
  issues: QualityIssue[]
}

export interface FrontierState {
  status: 'idle' | 'loading' | 'ready' | 'error'
  result: FrontierResult | null
  error: string | null
}

export interface PortfolioAnalysis {
  status: 'loading' | 'error' | 'ready'
  progress: { done: number; total: number }
  errors: AnalysisError[]
  /** Avisos não fatais (ex.: IPCA indisponível) */
  notices: string[]
  /** O que exibir: o resultado atual ou, enquanto recarrega, o anterior */
  result: AnalysisResult | null
  /** true quando há um resultado antigo na tela e um novo está sendo calculado */
  isRefreshing: boolean
  range: PeriodRange | null
  /** Carteira efetivamente analisada (a última válida) */
  analyzedState: PortfolioState
  isOutdated: boolean
  /** Ativos cujos preços vieram de uma cópia antiga do cache (API fora do ar) */
  staleTickers: string[]
  /** Problemas de qualidade dos dados DENTRO da janela analisada */
  quality: TickerQuality[]
  availableRange: { min: ISODate; max: ISODate } | null
  frontier: FrontierState
  retry: () => void
}

export function usePortfolioAnalysis(state: PortfolioState): PortfolioAnalysis {
  // Última carteira válida ("ajuste de estado durante a renderização", padrão do React)
  const isValid = validatePortfolio(state).isValid
  const [lastValid, setLastValid] = useState<PortfolioState>(state)
  if (isValid && lastValid !== state) setLastValid(state)
  // useDeferredValue: digitar um peso não trava a tela enquanto recalculamos
  const analyzed = useDeferredValue(isValid ? state : lastValid)

  const tickers = useMemo(() => marketTickers(analyzed.items), [analyzed.items])

  // 1) Ibovespa + preços dos ativos
  const benchmarkQuery = useQuery({ queryKey: ['precos', '^BVSP'], queryFn: ({ signal }) => fetchBenchmark({ signal }) })
  const priceQueries = useQueries({
    queries: tickers.map((ticker) => ({
      queryKey: ['precos', ticker],
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchPriceSeries(ticker, { signal }),
      // Ticker inexistente não melhora tentando de novo
      retry: (count: number, err: unknown) => count < 1 && !(err instanceof Error && 'retryable' in err && err.retryable === false),
    })),
  })

  // 2) Janela de análise a partir do calendário de pregões
  const benchmarkPoints = benchmarkQuery.data?.points
  const calendar = useMemo(() => benchmarkPoints?.map((p) => p.date) ?? null, [benchmarkPoints])
  const { period } = analyzed
  const rangeOrError = useMemo((): { range: PeriodRange | null; error: string | null } => {
    if (!calendar || calendar.length === 0) return { range: null, error: null }
    try {
      return { range: resolvePeriod(period.preset, calendar, { start: period.start, end: period.end }), error: null }
    } catch (e) {
      return { range: null, error: toUserMessage(e) }
    }
  }, [calendar, period.preset, period.start, period.end])
  const range = rangeOrError.range

  // 3) CDI (obrigatório) e IPCA (opcional) da janela
  const cdiQuery = useQuery({
    queryKey: ['cdi', range?.start, range?.end],
    queryFn: ({ signal }) => fetchCdiDaily(range!.start, range!.end, { signal }),
    enabled: !!range,
  })
  const ipcaQuery = useQuery({
    queryKey: ['ipca', range?.start, range?.end],
    queryFn: ({ signal }) => fetchIpcaMonthly(range!.start, range!.end, { signal }),
    enabled: !!range,
    retry: 1,
  })

  const errors: AnalysisError[] = []
  if (benchmarkQuery.error) errors.push({ ticker: '^BVSP', message: `Ibovespa: ${toUserMessage(benchmarkQuery.error)}` })
  priceQueries.forEach((q, i) => {
    if (q.error) errors.push({ ticker: tickers[i], message: toUserMessage(q.error) })
  })
  if (rangeOrError.error) errors.push({ message: rangeOrError.error })
  if (cdiQuery.error) errors.push({ ticker: 'CDI', message: toUserMessage(cdiQuery.error) })

  const priceData = priceQueries.map((q) => q.data)
  const allPricesLoaded = priceData.every((d): d is PriceSeries => !!d)
  const ipcaSettled = ipcaQuery.isSuccess || ipcaQuery.isError
  const ready = !!benchmarkQuery.data && allPricesLoaded && !!range && !!cdiQuery.data && ipcaSettled
  const priceStamp = priceQueries.map((q) => q.dataUpdatedAt).join(',')

  // 4) Análise completa (pura e síncrona)
  const analysis = useMemo((): { result: AnalysisResult | null; error: string | null } => {
    if (!ready || !benchmarkQuery.data || !cdiQuery.data || !range) return { result: null, error: null }
    try {
      const prices: Record<string, PriceSeries['points']> = {}
      tickers.forEach((t, i) => {
        prices[t] = (priceData[i] as PriceSeries).points
      })
      // A validação da tela aceita soma 100% ± 0,01 p.p.; o motor exige soma exata → normalizamos
      const sum = sumWeights(analyzed.items)
      const items = analyzed.items.map((i) => ({ ...i, weight: i.weight / sum }))
      const result = runAnalysis({
        items,
        prices,
        benchmark: benchmarkQuery.data.points,
        cdi: cdiQuery.data,
        ipca: ipcaQuery.data ?? [],
        start: range.start,
        end: range.end,
        initialValue: analyzed.initialValue,
        rebalance: analyzed.rebalance,
      })
      return { result, error: null }
    } catch (e) {
      return { result: null, error: toUserMessage(e) }
    }
    // priceStamp representa priceData (array novo a cada renderização)
    // oxlint-disable-next-line react/exhaustive-deps
  }, [ready, priceStamp, benchmarkQuery.dataUpdatedAt, cdiQuery.dataUpdatedAt, ipcaQuery.dataUpdatedAt, range, analyzed, tickers])
  if (analysis.error) errors.push({ message: analysis.error })

  // Enquanto uma nova janela/ativo carrega, mantemos o último resultado na tela
  const current = analysis.result
  const [lastResult, setLastResult] = useState<AnalysisResult | null>(null)
  if (current && current !== lastResult) setLastResult(current)
  const shown = current ?? (errors.length === 0 ? lastResult : null)

  // 5) Fronteira eficiente no Web Worker: só recalcula se ativos, janela ou pesos mudarem
  const frontierKey = current
    ? `${current.aligned.effectiveStart}|${current.aligned.effectiveEnd}|${current.frontierInput.tickers.join(',')}|${current.frontierInput.userWeights.map((w) => w.toFixed(6)).join(',')}`
    : null
  const [frontierDone, setFrontierDone] = useState<{ key: string; result: FrontierResult | null; error: string | null } | null>(null)
  useEffect(() => {
    if (!frontierKey || !current) return
    const controller = new AbortController()
    runFrontier(current.frontierInput, controller.signal).then(
      (r) => setFrontierDone({ key: frontierKey, result: r, error: null }),
      (e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        setFrontierDone({ key: frontierKey, result: null, error: toUserMessage(e) })
      },
    )
    return () => controller.abort()
    // current é lido do fechamento; frontierKey resume o que importa dele
    // oxlint-disable-next-line react/exhaustive-deps
  }, [frontierKey])
  const frontier: FrontierState = !frontierDone
    ? { status: frontierKey ? 'loading' : 'idle', result: null, error: null }
    : frontierDone.key === frontierKey
      ? { status: frontierDone.error ? 'error' : 'ready', result: frontierDone.result, error: frontierDone.error }
      : { status: 'loading', result: frontierDone.result, error: null }

  const notices: string[] = []
  if (ipcaQuery.isError) notices.push('Não foi possível carregar o IPCA agora; o retorno real e a linha de inflação ficarão indisponíveis.')

  const staleTickers = [
    ...(benchmarkQuery.data?.stale ? ['Ibovespa'] : []),
    ...priceData.flatMap((d) => (d?.stale ? [d.ticker] : [])),
  ]

  // Qualidade dos dados: só o que cai dentro da janela efetiva interessa ao usuário
  const quality: TickerQuality[] = []
  if (shown) {
    const s = shown.aligned.effectiveStart
    const e = shown.aligned.effectiveEnd
    const inPortfolio = new Set(shown.aligned.tickers)
    const seriesList = [...priceData, benchmarkQuery.data].filter((d): d is PriceSeries => !!d)
    for (const series of seriesList) {
      if (series.ticker !== '^BVSP' && !inPortfolio.has(series.ticker)) continue
      const issues = series.quality.filter((q) => q.end >= s && q.start <= e)
      if (issues.length > 0) quality.push({ ticker: series.ticker === '^BVSP' ? 'Ibovespa' : series.ticker, issues })
    }
  }

  const total = tickers.length + 3 // ativos + Ibovespa + CDI + IPCA
  const done =
    priceQueries.filter((q) => q.isSuccess).length + (benchmarkQuery.isSuccess ? 1 : 0) + (cdiQuery.isSuccess ? 1 : 0) + (ipcaSettled ? 1 : 0)

  const retry = () => {
    if (benchmarkQuery.isError) void benchmarkQuery.refetch()
    priceQueries.forEach((q) => {
      if (q.isError) void q.refetch()
    })
    if (cdiQuery.isError) void cdiQuery.refetch()
    if (ipcaQuery.isError) void ipcaQuery.refetch()
  }

  return {
    status: current ? 'ready' : errors.length > 0 ? 'error' : 'loading',
    progress: { done, total },
    errors,
    notices,
    result: shown,
    isRefreshing: !current && errors.length === 0 && !!lastResult,
    range,
    analyzedState: analyzed,
    isOutdated: !isValid,
    staleTickers,
    quality,
    availableRange: calendar && calendar.length > 0 ? { min: calendar[0], max: calendar[calendar.length - 1] } : null,
    frontier,
    retry,
  }
}
