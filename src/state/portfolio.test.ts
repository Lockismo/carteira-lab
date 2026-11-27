import { describe, expect, it } from 'vitest'
import { CDI_ASSET, type Asset } from '../types'
import {
  MAX_ASSETS,
  createInitialState,
  marketTickers,
  portfolioReducer,
  roundWeightsToStep,
  sumWeights,
  validatePortfolio,
} from './portfolio'

const asset = (ticker: string): Asset => ({ ticker, name: ticker, kind: 'acao' })

describe('roundWeightsToStep', () => {
  it('distribui 1/3 em passos de 0,1 p.p. com soma exata de 100%', () => {
    // 1/3 = 33,333...% → 333 unidades de 0,1 p.p. cada, sobra 1 unidade para o 1º maior resto
    const w = roundWeightsToStep([1, 1, 1])
    expect(w).toEqual([0.334, 0.333, 0.333])
    expect(sumWeights(w.map((weight) => ({ asset: asset('X'), weight })))).toBeCloseTo(1, 12)
  })

  it('normaliza pesos que não somam 1, mantendo as proporções', () => {
    // 0,2 e 0,6 (soma 0,8) → 25% e 75%
    expect(roundWeightsToStep([0.2, 0.6])).toEqual([0.25, 0.75])
  })

  it('trata pesos negativos como zero e tudo-zero como zero', () => {
    expect(roundWeightsToStep([-1, 1])).toEqual([0, 1])
    expect(roundWeightsToStep([0, 0])).toEqual([0, 0])
  })
})

describe('portfolioReducer', () => {
  it('começa com a carteira moderada válida (soma 100%)', () => {
    const s = createInitialState()
    expect(s.presetId).toBe('moderada')
    expect(validatePortfolio(s).isValid).toBe(true)
  })

  it('ao adicionar, o novo ativo recebe o que falta para 100%', () => {
    let s = portfolioReducer(createInitialState(), { type: 'clear' })
    s = portfolioReducer(s, { type: 'add', asset: asset('PETR4') })
    expect(s.items[0].weight).toBe(1)
    s = portfolioReducer(s, { type: 'setWeight', ticker: 'PETR4', weight: 0.6 })
    s = portfolioReducer(s, { type: 'add', asset: asset('vale3') })
    expect(s.items[1]).toMatchObject({ asset: { ticker: 'VALE3' }, weight: 0.4 })
    expect(s.presetId).toBeNull()
  })

  it('ignora ativo repetido e respeita o limite de ativos', () => {
    let s = portfolioReducer(createInitialState(), { type: 'clear' })
    s = portfolioReducer(s, { type: 'add', asset: asset('PETR4') })
    const same = portfolioReducer(s, { type: 'add', asset: asset('PETR4') })
    expect(same.items).toHaveLength(1)
    for (let i = 0; i < MAX_ASSETS + 3; i++) s = portfolioReducer(s, { type: 'add', asset: asset(`AAAA${i}`) })
    expect(s.items).toHaveLength(MAX_ASSETS)
  })

  it('limita o peso entre 0 e 100%', () => {
    let s = portfolioReducer(createInitialState(), { type: 'clear' })
    s = portfolioReducer(s, { type: 'add', asset: asset('PETR4') })
    expect(portfolioReducer(s, { type: 'setWeight', ticker: 'PETR4', weight: 1.7 }).items[0].weight).toBe(1)
    expect(portfolioReducer(s, { type: 'setWeight', ticker: 'PETR4', weight: -0.2 }).items[0].weight).toBe(0)
  })

  it('distribui igualmente e ajusta para 100%', () => {
    let s = portfolioReducer(createInitialState(), { type: 'clear' })
    for (const t of ['A1111', 'B2222', 'C3333']) s = portfolioReducer(s, { type: 'add', asset: asset(t) })
    s = portfolioReducer(s, { type: 'equalize' })
    expect(s.items.map((i) => i.weight)).toEqual([0.334, 0.333, 0.333])
    s = portfolioReducer(s, { type: 'setWeight', ticker: 'A1111', weight: 0.1 })
    s = portfolioReducer(s, { type: 'setWeight', ticker: 'B2222', weight: 0.1 })
    s = portfolioReducer(s, { type: 'setWeight', ticker: 'C3333', weight: 0.2 })
    // 10/10/20 (soma 40%) → 25/25/50
    s = portfolioReducer(s, { type: 'normalize' })
    expect(s.items.map((i) => i.weight)).toEqual([0.25, 0.25, 0.5])
  })

  it('aplica pesos ótimos da fronteira com soma exata de 100%', () => {
    let s = portfolioReducer(createInitialState(), { type: 'clear' })
    s = portfolioReducer(s, { type: 'add', asset: CDI_ASSET })
    s = portfolioReducer(s, { type: 'add', asset: asset('BOVA11') })
    s = portfolioReducer(s, { type: 'applyWeights', weights: { CDI: 0.71234, BOVA11: 0.28766 } })
    expect(s.items.map((i) => i.weight)).toEqual([0.712, 0.288])
    expect(validatePortfolio(s).isValid).toBe(true)
  })

  it('carregar um exemplo substitui a composição', () => {
    const s = portfolioReducer(createInitialState('moderada'), { type: 'loadPreset', presetId: 'arrojada' })
    expect(s.presetId).toBe('arrojada')
    expect(s.items.some((i) => i.asset.ticker === 'SMAL11')).toBe(true)
    expect(validatePortfolio(s).isValid).toBe(true)
  })
})

describe('validatePortfolio', () => {
  it('acusa soma diferente de 100% com a soma formatada em pt-BR', () => {
    let s = portfolioReducer(createInitialState(), { type: 'clear' })
    s = portfolioReducer(s, { type: 'add', asset: asset('PETR4') })
    s = portfolioReducer(s, { type: 'setWeight', ticker: 'PETR4', weight: 0.875 })
    const v = validatePortfolio(s)
    expect(v.isValid).toBe(false)
    expect(v.errors[0]).toContain('87,50%')
  })

  it('aceita erro de arredondamento de até 0,01 p.p.', () => {
    let s = portfolioReducer(createInitialState(), { type: 'clear' })
    s = portfolioReducer(s, { type: 'add', asset: asset('A1111') })
    s = portfolioReducer(s, { type: 'setWeight', ticker: 'A1111', weight: 0.33333 })
    s = portfolioReducer(s, { type: 'add', asset: asset('B2222') })
    s = portfolioReducer(s, { type: 'setWeight', ticker: 'B2222', weight: 0.33333 })
    s = portfolioReducer(s, { type: 'add', asset: asset('C3333') })
    s = portfolioReducer(s, { type: 'setWeight', ticker: 'C3333', weight: 0.33333 })
    expect(validatePortfolio(s).isValid).toBe(true)
  })

  it('valida carteira vazia, valor inicial e período personalizado', () => {
    const empty = portfolioReducer(createInitialState(), { type: 'clear' })
    expect(validatePortfolio(empty).errors[0]).toMatch(/pelo menos um ativo/)
    const zero = portfolioReducer(createInitialState(), { type: 'setInitialValue', value: 0 })
    expect(validatePortfolio(zero).isValid).toBe(false)
    const badPeriod = portfolioReducer(createInitialState(), {
      type: 'setPeriod',
      period: { preset: 'personalizado', start: '2025-01-10', end: '2024-01-10' },
    })
    expect(validatePortfolio(badPeriod).errors).toContain('A data de início precisa ser anterior à data de fim.')
  })
})

describe('marketTickers', () => {
  it('exclui o ativo sintético CDI (vem do Banco Central)', () => {
    expect(marketTickers(createInitialState('moderada').items)).not.toContain('CDI')
  })
})
