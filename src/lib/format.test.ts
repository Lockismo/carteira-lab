import { describe, expect, it } from 'vitest'
import {
  formatBRL,
  formatBRLCompact,
  formatDate,
  formatMonthYear,
  formatMonthYearShort,
  formatNumber,
  formatPercent,
  formatPercentOfCdi,
  parseBRNumber,
} from './format'

// O Intl separa "R$" do número com espaço não separável (U+00A0): normalizamos para comparar
const n = (s: string) => s.replace(/\s/g, ' ')

describe('formatação pt-BR', () => {
  it('moeda', () => {
    expect(n(formatBRL(1234.56))).toBe('R$ 1.234,56')
    expect(n(formatBRL(-0.001))).toBe('R$ 0,00') // sem "menos zero"
    expect(n(formatBRL(-10))).toBe('-R$ 10,00')
    expect(formatBRL(NaN)).toBe('—')
    expect(formatBRL(null)).toBe('—')
    expect(n(formatBRLCompact(1_250_000))).toMatch(/^R\$ 1,3 mi/)
  })

  it('percentual e número', () => {
    expect(formatPercent(0.1234)).toBe('12,34%')
    expect(formatPercent(0.1234, 2, true)).toBe('+12,34%')
    expect(formatPercent(-0.031, 2, true)).toBe('-3,10%')
    expect(formatPercent(0, 2, true)).toBe('0,00%')
    expect(formatNumber(1.2345)).toBe('1,23')
    expect(formatNumber(1234567.891)).toBe('1.234.567,89')
    expect(formatPercentOfCdi(1.123)).toBe('112% do CDI')
    expect(formatPercent(Infinity)).toBe('—')
  })

  it('datas sem depender do fuso', () => {
    expect(formatDate('2026-11-27')).toBe('27/11/2026')
    expect(formatMonthYear('2026-11-27')).toBe('nov/2026')
    expect(formatMonthYearShort('2026-01-05')).toBe('jan/26')
    expect(formatDate('2026-13-01')).toBe('—')
    expect(formatDate(null)).toBe('—')
  })
})

describe('parseBRNumber (digitação do usuário)', () => {
  it.each([
    ['12,5', 12.5],
    ['1.234,56', 1234.56],
    ['12.5', 12.5],
    ['0.125', 0.125],
    ['1.234', 1234],
    ['R$ 10.000,00', 10000],
    ['1,234.56', 1234.56],
    ['−3,5', -3.5],
  ])('%s → %d', (input, expected) => {
    expect(parseBRNumber(input)).toBe(expected)
  })

  it.each(['', '-', 'abc', '1,2,3'])('%s → null', (input) => {
    expect(parseBRNumber(input)).toBeNull()
  })
})
