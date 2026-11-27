import { describe, expect, it } from 'vitest'
import {
  addDays,
  addYears,
  civilFromDays,
  compareISODate,
  daysFromCivil,
  daysInMonth,
  diffDays,
  eachCalendarDay,
  fromDayNumber,
  isValidISODate,
  lastDayOfMonthKey,
  monthKeyOf,
  parseISODate,
  quarterOf,
  toDayNumber,
} from './dates'

describe('datas ISO sem fuso horário', () => {
  it('interpreta AAAA-MM-DD como inteiros', () => {
    expect(parseISODate('2024-01-31')).toEqual({ year: 2024, month: 1, day: 31 })
    expect(() => parseISODate('2024-02-30')).toThrow()
    expect(() => parseISODate('31/01/2024')).toThrow()
    expect(isValidISODate('2024-02-29')).toBe(true)
    expect(isValidISODate('2023-02-29')).toBe(false)
    expect(isValidISODate('2024-13-01')).toBe(false)
    expect(isValidISODate(20240101)).toBe(false)
  })

  it('dias por mês, inclusive anos bissextos', () => {
    expect(daysInMonth(2024, 2)).toBe(29)
    expect(daysInMonth(2023, 2)).toBe(28)
    expect(daysInMonth(1900, 2)).toBe(28)
    expect(daysInMonth(2000, 2)).toBe(29)
    expect(daysInMonth(2024, 4)).toBe(30)
    expect(daysInMonth(2024, 12)).toBe(31)
  })

  it('número do dia bate com Date.UTC (independe do fuso) em 40 anos de datas', () => {
    expect(daysFromCivil(1970, 1, 1)).toBe(0)
    const start = Date.UTC(1995, 0, 1) / 86400000
    const end = Date.UTC(2035, 11, 31) / 86400000
    for (let d = start; d <= end; d++) {
      const dt = new Date(d * 86400000)
      const ymd = civilFromDays(d)
      expect(ymd.year).toBe(dt.getUTCFullYear())
      expect(ymd.month).toBe(dt.getUTCMonth() + 1)
      expect(ymd.day).toBe(dt.getUTCDate())
      expect(daysFromCivil(ymd.year, ymd.month, ymd.day)).toBe(d)
    }
  })

  it('ida e volta entre ISO e número do dia', () => {
    expect(fromDayNumber(toDayNumber('2026-11-27'))).toBe('2026-11-27')
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29')
    expect(addDays('2024-12-31', 1)).toBe('2025-01-01')
    expect(addDays('2025-03-01', -1)).toBe('2025-02-28')
    expect(diffDays('2024-01-01', '2025-01-01')).toBe(366)
  })

  it('addYears: mesmo dia N anos antes; 29/02 vira 28/02', () => {
    expect(addYears('2026-11-27', -5)).toBe('2021-11-27')
    expect(addYears('2024-02-29', -1)).toBe('2023-02-28')
    expect(addYears('2024-02-29', 4)).toBe('2028-02-29')
    expect(addYears('2024-02-29', -3)).toBe('2021-02-28')
  })

  it('trimestre, chave de mês e último dia do mês', () => {
    expect(quarterOf('2024-01-01')).toBe(1)
    expect(quarterOf('2024-03-31')).toBe(1)
    expect(quarterOf('2024-04-01')).toBe(2)
    expect(quarterOf('2024-12-31')).toBe(4)
    expect(monthKeyOf('2024-03-15')).toBe('2024-03')
    expect(lastDayOfMonthKey('2024-02')).toBe('2024-02-29')
    expect(lastDayOfMonthKey('2025-02')).toBe('2025-02-28')
    expect(() => lastDayOfMonthKey('2025-13')).toThrow()
  })

  it('eachCalendarDay é inclusivo e atravessa virada de ano', () => {
    expect(eachCalendarDay('2024-12-30', '2025-01-02')).toEqual(['2024-12-30', '2024-12-31', '2025-01-01', '2025-01-02'])
    expect(eachCalendarDay('2024-01-05', '2024-01-05')).toEqual(['2024-01-05'])
    expect(eachCalendarDay('2024-01-06', '2024-01-05')).toEqual([])
  })

  it('comparação cronológica', () => {
    expect(compareISODate('2024-01-31', '2024-02-01')).toBeLessThan(0)
    expect(compareISODate('2024-02-01', '2024-02-01')).toBe(0)
    expect(compareISODate('2025-01-01', '2024-12-31')).toBeGreaterThan(0)
  })
})
