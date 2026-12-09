import { describe, expect, it } from 'vitest'
import {
  annualizedReturn,
  annualizedVolatility,
  arithmeticAnnualReturn,
  beta,
  buildIpcaIndex,
  computeMetrics,
  cumulativeReturn,
  drawdownSeries,
  maxDrawdown,
  realReturn,
  sharpeRatio,
  wealthFromReturns,
} from './metrics'
import type { SimulationResult } from './types'

const SQRT_252 = Math.sqrt(252) // 15,874507866…

describe('retorno acumulado, anualizado e volatilidade (exemplo à mão)', () => {
  const r = [0.1, -0.05, 0.02]

  it('retorno acumulado = Π(1 + r) − 1', () => {
    // 1,10 × 0,95 = 1,045;  1,045 × 1,02 = 1,0659  →  acumulado = 0,0659 (6,59%)
    expect(cumulativeReturn(r)).toBeCloseTo(0.0659, 12)
    expect(cumulativeReturn([])).toBe(0)
  })

  it('retorno anualizado geométrico = (1 + acumulado)^(252 / n) − 1', () => {
    // n = 3 intervalos → expoente 252 / 3 = 84
    // 1,0659^84 = e^(84 × ln 1,0659) = e^(84 × 0,0638200) = e^5,36088 ≈ 212,9035  →  211,9035 (21.190%)
    expect(annualizedReturn(r)).toBeCloseTo(Math.pow(1.0659, 84) - 1, 6)
    expect(annualizedReturn(r)).toBeCloseTo(211.90351, 4)
    expect(annualizedReturn([])).toBeNaN()
  })

  it('anualizado de 252 retornos diários iguais recupera a taxa anual', () => {
    // (1 + 0,0005)^252 − 1 em 252 pregões → expoente 252/252 = 1 → o próprio acumulado
    const daily = new Array<number>(252).fill(0.0005)
    expect(annualizedReturn(daily)).toBeCloseTo(Math.pow(1.0005, 252) - 1, 12)
    // 504 pregões (2 anos) → anualizado igual ao de 1 ano
    expect(annualizedReturn(new Array<number>(504).fill(0.0005))).toBeCloseTo(Math.pow(1.0005, 252) - 1, 12)
  })

  it('volatilidade anualizada = desvio amostral × √252', () => {
    // média = 0,07/3 = 0,0233333; desvios: 0,0766667; −0,0733333; −0,0033333
    // Σ quadrados = 0,01126667 → variância amostral = 0,01126667 / 2 = 0,00563333
    // desvio diário = 0,07505553 → × 15,8745079 = 1,19146968 (119,15% a.a.)
    expect(annualizedVolatility(r)).toBeCloseTo(0.07505553499 * SQRT_252, 9)
    expect(annualizedVolatility(r)).toBeCloseTo(1.19146968, 7)
    expect(annualizedVolatility([0.01])).toBeNaN()
  })

  it('perda total devolve −100% anualizado (sem NaN)', () => {
    expect(annualizedReturn([0.1, -1, 0])).toBe(-1)
  })
})

describe('índice de Sharpe (excesso diário sobre o CDI)', () => {
  const r = [0.1, -0.05, 0.02]

  it('com taxa livre de risco constante (1% por período)', () => {
    // excesso = [0,09; −0,06; 0,01] → média = 0,04/3 = 0,0133333
    // somar uma constante não muda o desvio: 0,07505553 (igual ao de r)
    // Sharpe = 0,0133333 / 0,07505553 × 15,8745079 = 0,177646 × 15,8745079 = 2,82005
    expect(sharpeRatio(r, 0.01)).toBeCloseTo(2.8200466, 6)
    // forma vetorial equivalente
    expect(sharpeRatio(r, [0.01, 0.01, 0.01])).toBeCloseTo(2.8200466, 6)
  })

  it('com taxa livre de risco variável (rf = [1%; 0%; 2%])', () => {
    // excesso = [0,10 − 0,01; −0,05 − 0; 0,02 − 0,02] = [0,09; −0,05; 0,00]
    // média = 0,04/3 = 0,0133333; desvios: 0,0766667; −0,0633333; −0,0133333
    // Σ quadrados = 0,00587778 + 0,00401111 + 0,00017778 = 0,01006667 → variância = 0,00503333
    // desvio = 0,07094599 → Sharpe = 0,0133333 / 0,07094599 × 15,8745079 = 2,98340
    expect(sharpeRatio(r, [0.01, 0, 0.02])).toBeCloseTo(2.9833978, 6)
  })

  it('null quando o excesso não varia (carteira 100% CDI) ou com menos de 2 retornos', () => {
    const cdi = [0.0004, 0.00041, 0.0004, 0.00039]
    expect(sharpeRatio(cdi, cdi)).toBeNull()
    expect(sharpeRatio([0.01], [0.0004])).toBeNull()
  })

  it('lança erro se as séries tiverem tamanhos diferentes', () => {
    expect(() => sharpeRatio(r, [0.01, 0.01])).toThrow()
  })
})

describe('drawdown', () => {
  const dates = ['2024-01-01', '2024-01-02', '2024-01-03', '2024-01-04', '2024-01-05', '2024-01-08']

  it('exemplo à mão: [100, 120, 90, 95, 130, 110]', () => {
    // topo corrente: 100, 120, 120, 120, 130, 130
    // DD: 0; 0; 90/120 − 1 = −25%; 95/120 − 1 = −20,83%; 0; 110/130 − 1 = −15,38%
    // pior queda: −25%, do topo em 02/01 (idx 1) ao fundo em 03/01 (idx 2) → 1 pregão de queda
    // recuperação: primeiro W ≥ 120 após o fundo = 130 em 05/01 (idx 4) → 2 pregões
    const w = [100, 120, 90, 95, 130, 110]
    const dd = drawdownSeries(w)
    expect(dd[0]).toBe(0)
    expect(dd[2]).toBeCloseTo(-0.25, 12)
    expect(dd[3]).toBeCloseTo(95 / 120 - 1, 12)
    expect(dd[5]).toBeCloseTo(110 / 130 - 1, 12)
    const info = maxDrawdown(w, dates)
    expect(info.maxDrawdown).toBeCloseTo(-0.25, 12)
    expect(info.peakDate).toBe(dates[1])
    expect(info.troughDate).toBe(dates[2])
    expect(info.recoveryDate).toBe(dates[4])
    expect(info.declineDays).toBe(1)
    expect(info.recoveryDays).toBe(2)
  })

  it('queda sem recuperação: [100, 110, 80, 70, 90, 100]', () => {
    // topo 110 (idx 1); fundo 70 (idx 3): 70/110 − 1 = −36,36%; nunca volta a 110
    const w = [100, 110, 80, 70, 90, 100]
    const info = maxDrawdown(w, dates)
    expect(info.maxDrawdown).toBeCloseTo(70 / 110 - 1, 12)
    expect(info.peakDate).toBe(dates[1])
    expect(info.troughDate).toBe(dates[3])
    expect(info.recoveryDate).toBeNull()
    expect(info.recoveryDays).toBeNull()
    expect(info.declineDays).toBe(2)
  })

  it('sempre subindo: drawdown 0, topo = fundo = recuperação = primeira data', () => {
    const w = [100, 101, 102, 103, 104, 105]
    expect(maxDrawdown(w, dates)).toEqual({
      maxDrawdown: 0,
      peakDate: dates[0],
      troughDate: dates[0],
      recoveryDate: dates[0],
      declineDays: 0,
      recoveryDays: 0,
    })
    expect(drawdownSeries(w).every((x) => x === 0)).toBe(true)
  })

  it('topo tocado duas vezes: a queda conta a partir da última vez', () => {
    // [100, 120, 110, 120, 90, 120]: o topo 120 é retomado em idx 3; fundo 90 em idx 4 → 1 pregão
    const w = [100, 120, 110, 120, 90, 120]
    const info = maxDrawdown(w, dates)
    expect(info.maxDrawdown).toBeCloseTo(-0.25, 12)
    expect(info.peakDate).toBe(dates[3])
    expect(info.declineDays).toBe(1)
    expect(info.recoveryDate).toBe(dates[5])
    expect(info.recoveryDays).toBe(1)
  })

  it('valida tamanhos', () => {
    expect(() => maxDrawdown([], [])).toThrow()
    expect(() => maxDrawdown([100, 90], dates)).toThrow()
  })
})

describe('beta', () => {
  it('r = 2·b exatamente → beta 2', () => {
    // cov(2b, b) = 2·var(b) → beta = 2·var(b) / var(b) = 2
    const b = [0.01, -0.02, 0.015, 0.003, -0.007]
    expect(beta(b.map((x) => 2 * x), b)).toBeCloseTo(2, 12)
  })

  it('exemplo à mão com ruído', () => {
    // b = [0,01; −0,02; 0,03; 0,00], r = [0,02; −0,03; 0,05; 0,01]
    // cov amostral = 0,00205 / 3 = 0,00068333; var amostral de b = 0,0013 / 3 = 0,00043333
    // beta = 0,00068333 / 0,00043333 = 0,00205 / 0,0013 = 1,576923
    expect(beta([0.02, -0.03, 0.05, 0.01], [0.01, -0.02, 0.03, 0.0])).toBeCloseTo(1.5769230769, 9)
  })

  it('null quando o benchmark não varia ou há menos de 2 retornos', () => {
    expect(beta([0.01, 0.02, 0.03], [0.001, 0.001, 0.001])).toBeNull()
    expect(beta([0.01], [0.02])).toBeNull()
  })
})

describe('IPCA pró-rata por dia corrido', () => {
  // abril/2024 tem 30 dias; IPCA de abril = 1%, maio = 0%
  const ipca = [
    { month: '2024-04', rate: 0.01 },
    { month: '2024-05', rate: 0 },
  ]

  it('meio mês ≈ 1,01^(15/30) e mês inteiro = 1,01', () => {
    // 01/04 → 16/04 cobre os dias 1 a 15 de abril: 15 dias × (1,01)^(1/30) = 1,01^(15/30) = 1,0049876
    // 01/04 → 01/05 cobre abril inteiro (30 dias): 1,01^(30/30) = 1,01
    const idx = buildIpcaIndex(['2024-04-01', '2024-04-16', '2024-05-01'], ipca)
    expect(idx[0]).toBe(1)
    expect(idx[1]).toBeCloseTo(Math.pow(1.01, 15 / 30), 12)
    expect(idx[1]).toBeCloseTo(1.0049876, 7)
    expect(idx[2]).toBeCloseTo(1.01, 12)
  })

  it('mês que atravessa a virada: dias de cada mês com a taxa do próprio mês', () => {
    // 16/04 → 16/05: 15 dias de abril (1,01^(15/30)) + 15 dias de maio (1,00^(15/31)) = 1,01^0,5
    const idx = buildIpcaIndex(['2024-04-16', '2024-05-16'], ipca)
    expect(idx[1]).toBeCloseTo(Math.sqrt(1.01), 12)
  })

  it('null após o último dia do último mês publicado e após mês ausente', () => {
    // maio é o último mês publicado → 31/05 ainda tem índice; 03/06 não
    const idx = buildIpcaIndex(['2024-04-01', '2024-05-31', '2024-06-03'], ipca)
    expect(idx[1]).not.toBeNull()
    expect(idx[2]).toBeNull()
    // março ausente: a partir do primeiro intervalo que precisa de março, tudo null
    const gap = buildIpcaIndex(['2024-02-28', '2024-02-29', '2024-03-05', '2024-04-02'], [
      { month: '2024-02', rate: 0.005 },
      { month: '2024-04', rate: 0.01 },
    ])
    expect(gap[1]).toBeCloseTo(Math.pow(1.005, 1 / 29), 12)
    expect(gap[2]).toBeNull()
    expect(gap[3]).toBeNull()
    expect(buildIpcaIndex(['2024-04-01', '2024-04-02'], [])).toEqual([null, null])
  })

  it('retorno real até o último pregão coberto pelo IPCA', () => {
    // datas: 01/04, 16/04, 01/05, 03/06 (junho sem IPCA → 03/06 fica de fora)
    // nominal até 01/05: 1,02 × 1,03 − 1 = 0,0506; IPCA até 01/05 = 1,01 − 1 = 1%
    // real = 1,0506 / 1,01 − 1 = 0,0401980 (4,02%); anualizado com 2 intervalos: 1,040198^(252/2) − 1
    const dates = ['2024-04-01', '2024-04-16', '2024-05-01', '2024-06-03']
    const info = realReturn(dates, [0.02, 0.03, 0.5], ipca)
    expect(info).not.toBeNull()
    expect(info!.until).toBe('2024-05-01')
    expect(info!.ipcaCumulative).toBeCloseTo(0.01, 12)
    expect(info!.cumulative).toBeCloseTo(1.0506 / 1.01 - 1, 12)
    expect(info!.annualized).toBeCloseTo(Math.pow(1.0506 / 1.01, 126) - 1, 6)
    expect(realReturn(['2024-07-01', '2024-07-02'], [0.01], ipca)).toBeNull()
  })
})

describe('arithmeticAnnualReturn (média diária × 252)', () => {
  it('é a média aritmética × períodos por ano, sem compor', () => {
    // média de [0,1; −0,05; 0,02] = 0,0233333 → × 252 = 5,88
    expect(arithmeticAnnualReturn([0.1, -0.05, 0.02])).toBeCloseTo(5.88, 12)
    expect(arithmeticAnnualReturn([0.01, 0.03], 12)).toBeCloseTo(0.24, 12)
    expect(arithmeticAnnualReturn([])).toBeNaN()
  })
})

describe('computeMetrics', () => {
  it('reúne as métricas de forma consistente', () => {
    const dates = ['2024-01-02', '2024-01-03', '2024-01-04', '2024-01-05']
    const returns = [0.02, -0.01, 0.015]
    const wealth = wealthFromReturns(returns, 1000)
    const sim: SimulationResult = { dates, wealth, returns, rebalanceDates: [], finalWeights: [1] }
    const cdi = [0.0004, 0.0004, 0.0004]
    const ibov = [0.01, -0.005, 0.012]
    const m = computeMetrics({ sim, cdiReturns: cdi, benchmarkReturns: ibov })
    // patrimônio final = 1000 × 1,02 × 0,99 × 1,015 = 1024,947
    expect(m.finalValue).toBeCloseTo(1024.947, 9)
    expect(m.cumulativeReturn).toBeCloseTo(0.024947, 12)
    const cdiCum = Math.pow(1.0004, 3) - 1
    expect(m.cdiCumulative).toBeCloseTo(cdiCum, 15)
    expect(m.percentOfCdi).toBeCloseTo(0.024947 / cdiCum, 9)
    expect(m.tradingDays).toBe(3)
    expect(m.years).toBeCloseTo(3 / 252, 15)
    expect(m.realReturn).toBeNull()
    expect(m.sharpe).not.toBeNull()
    expect(m.beta).toBeCloseTo(beta(returns, ibov)!, 15)
    expect(m.drawdown.maxDrawdown).toBeCloseTo(-0.01, 12)
  })

  it('expõe as duas convenções de taxa anual e o Sharpe fecha com as médias diárias × 252', () => {
    const dates = ['2024-01-02', '2024-01-03', '2024-01-04', '2024-01-05']
    const returns = [0.02, -0.01, 0.015]
    const sim: SimulationResult = { dates, wealth: wealthFromReturns(returns, 1000), returns, rebalanceDates: [], finalWeights: [1] }
    const cdi = [0.0004, 0.0005, 0.0003]
    const m = computeMetrics({ sim, cdiReturns: cdi, benchmarkReturns: [0.01, -0.005, 0.012] })
    // média diária × 252: carteira (0,02 − 0,01 + 0,015) / 3 × 252 = 2,1; CDI 0,0004 × 252 = 0,1008
    expect(m.meanAnnualReturn).toBeCloseTo(2.1, 12)
    expect(m.cdiMeanAnnual).toBeCloseTo(0.1008, 12)
    // composto: (1 + acumulado)^(252 / 3) − 1
    expect(m.cdiAnnualized).toBeCloseTo(Math.pow(1.0004 * 1.0005 * 1.0003, 84) - 1, 12)
    // Sharpe = (retorno médio − CDI médio) ÷ (desvio do excesso × √252): o card mostra exatamente o numerador
    const excess = returns.map((r, i) => r - cdi[i])
    expect(m.sharpe).toBeCloseTo((m.meanAnnualReturn - m.cdiMeanAnnual) / annualizedVolatility(excess), 12)
  })

  it('CDI constante: a média diária × 252 fica abaixo do composto (13,0% composto ≈ 12,2%)', () => {
    const daily = Math.pow(1.13, 1 / 252) - 1
    const n = 252
    const cdi = new Array<number>(n).fill(daily)
    const dates = Array.from({ length: n + 1 }, (_, i) => `2024-01-${String(1 + (i % 28)).padStart(2, '0')}`)
    const sim: SimulationResult = { dates, wealth: wealthFromReturns(cdi, 1), returns: cdi, rebalanceDates: [], finalWeights: [1] }
    const m = computeMetrics({ sim, cdiReturns: cdi, benchmarkReturns: cdi.map((_, i) => (i % 2 ? 0.01 : -0.01)) })
    expect(m.cdiAnnualized).toBeCloseTo(0.13, 12)
    // 252 × (1,13^(1/252) − 1) = 252 × 0,000485108… = 0,122247…
    expect(m.cdiMeanAnnual).toBeCloseTo(0.122247, 6)
    expect(m.cdiMeanAnnual).toBeLessThan(m.cdiAnnualized)
  })

  it('"% do CDI" é null quando o CDI acumulado não é positivo', () => {
    const dates = ['2024-01-02', '2024-01-03', '2024-01-04']
    const sim: SimulationResult = { dates, wealth: [100, 101, 102], returns: [0.01, 102 / 101 - 1], rebalanceDates: [], finalWeights: [1] }
    const m = computeMetrics({ sim, cdiReturns: [0, 0], benchmarkReturns: [0.01, 0.02] })
    expect(m.percentOfCdi).toBeNull()
  })

  it('patrimônio a partir de retornos', () => {
    // 100 → 100 × 1,1 = 110 → 110 × 0,5 = 55
    const w = wealthFromReturns([0.1, -0.5], 100)
    expect(w).toHaveLength(3)
    expect(w[0]).toBe(100)
    expect(w[1]).toBeCloseTo(110, 12)
    expect(w[2]).toBeCloseTo(55, 12)
    expect(wealthFromReturns([], 100)).toEqual([100])
  })
})
