/**
 * Página principal: montagem da carteira (esquerda) e resultados em abas (direita).
 * No celular, as colunas viram uma pilha: carteira primeiro, resultados depois.
 */
import { ChartLine, Grid3x3, Landmark, Repeat, RotateCcw, Target } from 'lucide-react'
import { useEffect, useReducer, useState } from 'react'
import { AllocationDonut, allocationColors, CorrelationHeatmap, DrawdownChart, WealthChart } from '../components/charts'
import { Container } from '../components/layout/Layout'
import { AllocationList } from '../components/portfolio/AllocationList'
import { AssetSearch } from '../components/portfolio/AssetSearch'
import { PresetPicker } from '../components/portfolio/PresetPicker'
import { SimulationSettings } from '../components/portfolio/SimulationSettings'
import { DataNotices, MetricsGrid, ResultsSummary } from '../components/results/Overview'
import { FrontierPanel, RebalancePanel } from '../components/results/Panels'
import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/Card'
import { InfoTip } from '../components/ui/InfoTip'
import { ProgressBar } from '../components/ui/ProgressBar'
import { Skeleton } from '../components/ui/Skeleton'
import { Spinner } from '../components/ui/Spinner'
import { Tab, TabList, TabPanel, Tabs } from '../components/ui/Tabs'
import { usePortfolioAnalysis } from '../hooks/usePortfolioAnalysis'
import type { AnalysisResult } from '../lib/finance'
import { formatPercent } from '../lib/format'
import {
  MAX_ASSETS,
  createInitialState,
  loadStoredState,
  portfolioReducer,
  saveStoredState,
  validatePortfolio,
} from '../state/portfolio'
import { CDI_ASSET, CDI_TICKER } from '../types'

type TabId = 'visao' | 'correlacao' | 'fronteira' | 'rebalanceamento'

function OverviewTab({ result, initialValue }: { result: AnalysisResult; initialValue: number }) {
  const s = result.series
  const wealth = s.dates.map((date, i) => ({ date, carteira: s.carteira[i], cdi: s.cdi[i], ibovespa: s.ibovespa[i], ipca: s.ipca[i] }))
  const dd = result.drawdown
  const ddData = dd.dates.map((date, i) => ({ date, carteira: dd.carteira[i], ibovespa: dd.ibovespa[i] }))
  const mdd = result.metrics.drawdown
  return (
    <div className="flex flex-col gap-4">
      <ResultsSummary result={result} initialValue={initialValue} />
      <MetricsGrid result={result} />
      <Card>
        <CardHeader>
          <CardTitle as="h2">
            Evolução do patrimônio <InfoTip termo="patrimonio" size="sm" />
          </CardTitle>
          <CardDescription>Valor investido dia a dia, com proventos reinvestidos, comparado ao CDI, ao Ibovespa e à inflação.</CardDescription>
        </CardHeader>
        <CardContent>
          <WealthChart data={wealth} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle as="h2">
            Drawdown ao longo do tempo <InfoTip termo="graficoDrawdown" size="sm" />
          </CardTitle>
          <CardDescription>Quanto a carteira estava abaixo do seu último topo em cada dia.</CardDescription>
        </CardHeader>
        <CardContent>
          <DrawdownChart
            data={ddData}
            maxDrawdown={
              mdd.maxDrawdown < 0
                ? { value: mdd.maxDrawdown, peakDate: mdd.peakDate, troughDate: mdd.troughDate, recoveryDate: mdd.recoveryDate }
                : undefined
            }
          />
        </CardContent>
      </Card>
    </div>
  )
}

function CorrelationTab({ result }: { result: AnalysisResult }) {
  const tickers = result.aligned.tickers
  const target = result.frontierInput.userWeights
  const final = result.simulation.finalWeights
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle as="h2">
            Matriz de correlação <InfoTip termo="correlacao" size="sm" />
          </CardTitle>
          <CardDescription>
            Correlação dos retornos diários. Ativos pouco correlacionados (perto de 0 ou negativos) diversificam melhor. A renda fixa fica de fora.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CorrelationHeatmap tickers={result.correlation.tickers} matrix={result.correlation.matrix} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle as="h2">
            Pesos no fim do período <InfoTip termo="pesosFinais" size="sm" />
          </CardTitle>
          <CardDescription>Como a composição terminou, depois das oscilações e dos rebalanceamentos escolhidos.</CardDescription>
        </CardHeader>
        <CardContent>
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="text-xs text-fg-subtle">
                <th className="pb-1 text-left font-medium">Ativo</th>
                <th className="pb-1 text-right font-medium">Peso-alvo</th>
                <th className="pb-1 text-right font-medium">Peso final</th>
              </tr>
            </thead>
            <tbody>
              {tickers.map((t, i) => (
                <tr key={t} className="border-t border-border">
                  <td className="py-1.5 font-medium text-fg">{t === CDI_TICKER ? 'Renda fixa (CDI)' : t}</td>
                  <td className="py-1.5 text-right text-fg-muted">{formatPercent(target[i], 1)}</td>
                  <td className="py-1.5 text-right font-semibold text-fg">{formatPercent(final[i], 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}

function LoadingResults({ done, total }: { done: number; total: number }) {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <Card padded>
        <div className="flex items-center gap-3">
          <Spinner size="sm" label="" />
          <p className="text-sm text-fg-muted">
            Buscando preços, CDI e IPCA… ({done} de {total})
          </p>
        </div>
        <ProgressBar className="mt-3" value={done} max={total} aria-label="Progresso do carregamento dos dados" />
        <p className="mt-2 text-xs text-fg-subtle">A primeira consulta pode levar alguns segundos; depois os dados ficam salvos no navegador.</p>
      </Card>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-xl" />
    </div>
  )
}

export default function SimuladorPage() {
  const [state, dispatch] = useReducer(portfolioReducer, undefined, () => loadStoredState() ?? createInitialState())
  // Aba inicial pode vir da URL (?aba=fronteira): permite compartilhar um link direto
  const [tab, setTab] = useState<TabId>(() => {
    const aba = new URLSearchParams(window.location.search).get('aba')
    return aba === 'correlacao' || aba === 'fronteira' || aba === 'rebalanceamento' ? aba : 'visao'
  })
  const analysis = usePortfolioAnalysis(state)
  const validation = validatePortfolio(state)

  // Lembra a última carteira neste navegador (conveniência; nada vai para servidor)
  useEffect(() => saveStoredState(state), [state])

  const errorsByTicker = Object.fromEntries(analysis.errors.filter((e) => e.ticker && e.ticker !== '^BVSP').map((e) => [e.ticker!, e.message]))
  const colors = allocationColors(state.items.map((i) => ({ ticker: i.asset.ticker, weight: i.weight })))
  const hasCdi = state.items.some((i) => i.asset.ticker === CDI_TICKER)
  const full = state.items.length >= MAX_ASSETS
  const otherErrors = validation.errors.filter((e) => !e.startsWith('A soma') && !e.includes('valor inicial') && !e.includes('data'))
  const result = analysis.result

  return (
    <Container className="py-8 lg:py-10">
      <header className="mb-6 max-w-3xl">
        <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">Simule sua carteira de investimentos</h1>
        <p className="mt-2 text-fg-muted">
          Monte uma carteira com ações, FIIs, ETFs e renda fixa da B3 e veja retorno, risco e a comparação com o CDI e o Ibovespa, com dados
          históricos reais.
        </p>
      </header>

      {/* minmax(0,1fr): impede que um filho largo (tabela, abas) alargue a coluna no celular */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:items-start">
        {/* ------------------------------------------------ Montagem da carteira */}
        <section aria-labelledby="carteira-titulo" className="flex flex-col gap-4 lg:sticky lg:top-20">
          <Card>
            <CardHeader>
              <CardTitle as="h2" id="carteira-titulo">
                Sua carteira
              </CardTitle>
              <CardDescription>Comece por um exemplo ou monte do zero.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <PresetPicker activeId={state.presetId} onSelect={(presetId) => dispatch({ type: 'loadPreset', presetId })} />
              <div className="flex flex-col gap-2">
                <AssetSearch
                  selected={state.items.map((i) => i.asset.ticker)}
                  onAdd={(asset) => dispatch({ type: 'add', asset })}
                  disabled={full}
                  disabledReason={`Limite de ${MAX_ASSETS} ativos atingido`}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Landmark />}
                    disabled={hasCdi || full}
                    onClick={() => dispatch({ type: 'add', asset: CDI_ASSET })}
                  >
                    {hasCdi ? 'Renda fixa (CDI) incluída' : 'Adicionar renda fixa (100% do CDI)'}
                  </Button>
                  <InfoTip termo="rendaFixaCdi" size="sm" />
                  {state.items.length > 0 && (
                    <Button variant="ghost" size="sm" leftIcon={<RotateCcw />} onClick={() => dispatch({ type: 'clear' })} className="ml-auto">
                      Limpar
                    </Button>
                  )}
                </div>
              </div>
              {state.items.length > 0 && (
                <div className="flex items-center gap-4">
                  <AllocationDonut items={state.items.map((i) => ({ ticker: i.asset.ticker, weight: i.weight }))} size={112} />
                  <p className="text-xs leading-relaxed text-fg-muted">
                    Os pesos precisam somar <strong className="text-fg">100%</strong>. Digite com vírgula (ex.: 12,5) ou use ↑/↓ para ajustar de 1 em 1
                    ponto.
                  </p>
                </div>
              )}
              <AllocationList
                items={state.items}
                errorsByTicker={errorsByTicker}
                colorByTicker={colors}
                onWeightChange={(ticker, weight) => dispatch({ type: 'setWeight', ticker, weight })}
                onRemove={(ticker) => dispatch({ type: 'remove', ticker })}
                onEqualize={() => dispatch({ type: 'equalize' })}
                onNormalize={() => dispatch({ type: 'normalize' })}
              />
              {otherErrors.map((e) => (
                <p key={e} className="text-sm text-negative" role="alert">
                  {e}
                </p>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle as="h2">Simulação</CardTitle>
            </CardHeader>
            <CardContent>
              <SimulationSettings
                period={state.period}
                initialValue={state.initialValue}
                rebalance={state.rebalance}
                availableRange={analysis.availableRange}
                effectiveRange={result ? { start: result.aligned.effectiveStart, end: result.aligned.effectiveEnd } : null}
                onPeriodChange={(period) => dispatch({ type: 'setPeriod', period })}
                onInitialValueChange={(value) => dispatch({ type: 'setInitialValue', value })}
                onRebalanceChange={(rebalance) => dispatch({ type: 'setRebalance', rebalance })}
                rebalanceInfo={<InfoTip termo="rebalanceamento" size="sm" />}
                initialValueError={validation.errors.find((e) => e.includes('valor inicial'))}
                periodError={validation.errors.find((e) => e.includes('data'))}
              />
            </CardContent>
          </Card>
        </section>

        {/* ------------------------------------------------ Resultados */}
        <section aria-label="Resultados da simulação" className="flex min-w-0 flex-col gap-4">
          {analysis.isOutdated && result && (
            <Alert variant="warning" title="Resultados da última carteira válida">
              Ajuste a carteira (a soma dos pesos precisa ser 100%) para atualizar os resultados.
            </Alert>
          )}
          {analysis.errors.length > 0 && (
            <Alert
              variant="error"
              title="Não foi possível concluir a análise"
              action={
                <Button size="sm" variant="secondary" onClick={analysis.retry}>
                  Tentar novamente
                </Button>
              }
            >
              <ul className="list-disc space-y-1 pl-4">
                {analysis.errors.map((e, i) => (
                  <li key={i}>{e.message}</li>
                ))}
              </ul>
            </Alert>
          )}

          {!result && analysis.errors.length === 0 && <LoadingResults done={analysis.progress.done} total={analysis.progress.total} />}

          {result && (
            <>
              <DataNotices result={result} quality={analysis.quality} staleTickers={analysis.staleTickers} notices={analysis.notices} />
              <div className={analysis.isRefreshing ? 'pointer-events-none opacity-60 transition-opacity' : 'transition-opacity'}>
                <Tabs value={tab} onValueChange={setTab}>
                  <TabList>
                    <Tab value="visao" icon={<ChartLine />}>
                      Visão geral
                    </Tab>
                    <Tab value="correlacao" icon={<Grid3x3 />}>
                      Correlação
                    </Tab>
                    <Tab value="fronteira" icon={<Target />}>
                      Fronteira eficiente
                    </Tab>
                    <Tab value="rebalanceamento" icon={<Repeat />}>
                      Rebalanceamento
                    </Tab>
                  </TabList>
                  <TabPanel value="visao" className="pt-4">
                    <OverviewTab result={result} initialValue={analysis.analyzedState.initialValue} />
                  </TabPanel>
                  <TabPanel value="correlacao" className="pt-4">
                    <CorrelationTab result={result} />
                  </TabPanel>
                  <TabPanel value="fronteira" className="pt-4">
                    <FrontierPanel
                      frontier={analysis.frontier}
                      onApplyWeights={(weights) => {
                        dispatch({ type: 'applyWeights', weights })
                        setTab('visao')
                      }}
                    />
                  </TabPanel>
                  <TabPanel value="rebalanceamento" className="pt-4">
                    <RebalancePanel result={result} selected={analysis.analyzedState.rebalance} onSelect={(rebalance) => dispatch({ type: 'setRebalance', rebalance })} />
                  </TabPanel>
                </Tabs>
              </div>
            </>
          )}
          <p className="text-xs text-fg-subtle">
            Simulação educacional com dados históricos. Não é recomendação de investimento. Rentabilidade passada não garante rentabilidade futura.
          </p>
        </section>
      </div>
    </Container>
  )
}
