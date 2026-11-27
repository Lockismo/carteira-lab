/**
 * Utilitários de datas ISO 'AAAA-MM-DD' SEM fuso horário.
 *
 * Por que não usar `new Date('2024-01-31')`? Esse construtor interpreta a string
 * como meia-noite UTC; em horário de Brasília (UTC−3) o dia "volta" para 30/01
 * quando lido com getDate()/getMonth(). Aqui as datas são tratadas como inteiros
 * (ano, mês, dia) e a contagem de dias usa o algoritmo "days from civil"
 * (calendário gregoriano proléptico, de Howard Hinnant) — puro cálculo inteiro,
 * independente do fuso e do relógio da máquina.
 */
import type { ISODate } from '../../types'

export interface YMD {
  year: number
  /** 1 a 12 */
  month: number
  /** 1 a 31 */
  day: number
}

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

/** Quantidade de dias do mês (month de 1 a 12). */
export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31
}

/** true se `value` é uma string 'AAAA-MM-DD' que representa um dia existente. */
export function isValidISODate(value: unknown): value is ISODate {
  if (typeof value !== 'string') return false
  const m = ISO_RE.exec(value)
  if (!m) return false
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month)
}

/** 'AAAA-MM-DD' → { year, month, day }. Lança erro se a data for inválida. */
export function parseISODate(iso: ISODate): YMD {
  const m = ISO_RE.exec(iso)
  if (!m) throw new Error(`Data inválida: "${iso}" (formato esperado: AAAA-MM-DD).`)
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    throw new Error(`Data inválida: "${iso}".`)
  }
  return { year, month, day }
}

/** (2024, 1, 5) → '2024-01-05' */
export function toISODate(year: number, month: number, day: number): ISODate {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/**
 * Compara duas datas ISO: negativo se a < b, 0 se iguais, positivo se a > b.
 * Strings 'AAAA-MM-DD' com zeros à esquerda ordenam lexicograficamente igual à ordem cronológica.
 */
export function compareISODate(a: ISODate, b: ISODate): number {
  return a < b ? -1 : a > b ? 1 : 0
}

/** Número de dias desde 1970-01-01 (pode ser negativo). Algoritmo "days from civil". */
export function daysFromCivil(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year
  const era = Math.floor(y / 400)
  const yoe = y - era * 400 // [0, 399]
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1 // [0, 365]
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy // [0, 146096]
  return era * 146097 + doe - 719468
}

/** Inverso de daysFromCivil. */
export function civilFromDays(dayNumber: number): YMD {
  const z = dayNumber + 719468
  const era = Math.floor(z / 146097)
  const doe = z - era * 146097
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365)
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100))
  const mp = Math.floor((5 * doy + 2) / 153)
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1
  const month = mp + (mp < 10 ? 3 : -9)
  const year = yoe + era * 400 + (month <= 2 ? 1 : 0)
  return { year, month, day }
}

/** 'AAAA-MM-DD' → número do dia (dias desde 1970-01-01). */
export function toDayNumber(iso: ISODate): number {
  const { year, month, day } = parseISODate(iso)
  return daysFromCivil(year, month, day)
}

/** Número do dia → 'AAAA-MM-DD'. */
export function fromDayNumber(dayNumber: number): ISODate {
  const { year, month, day } = civilFromDays(dayNumber)
  return toISODate(year, month, day)
}

/** Soma (ou subtrai, com n negativo) dias corridos. */
export function addDays(iso: ISODate, n: number): ISODate {
  return fromDayNumber(toDayNumber(iso) + n)
}

/** Dias corridos de a até b (b − a). */
export function diffDays(a: ISODate, b: ISODate): number {
  return toDayNumber(b) - toDayNumber(a)
}

/**
 * Mesmo dia/mês N anos depois (N negativo = antes). 29/02 em ano não bissexto vira 28/02.
 * Ex.: addYears('2024-02-29', -1) → '2023-02-28'.
 */
export function addYears(iso: ISODate, n: number): ISODate {
  const { year, month, day } = parseISODate(iso)
  const targetYear = year + n
  return toISODate(targetYear, month, Math.min(day, daysInMonth(targetYear, month)))
}

/** Trimestre civil (1 a 4) da data. */
export function quarterOf(iso: ISODate): number {
  return Math.floor((parseISODate(iso).month - 1) / 3) + 1
}

/** '2024-03-15' → '2024-03' (chave de mês, mesmo formato do IPCA). */
export function monthKeyOf(iso: ISODate): string {
  parseISODate(iso)
  return iso.slice(0, 7)
}

/** Último dia do mês 'AAAA-MM' → 'AAAA-MM-DD'. */
export function lastDayOfMonthKey(monthKey: string): ISODate {
  const m = /^(\d{4})-(\d{2})$/.exec(monthKey)
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) throw new Error(`Mês inválido: "${monthKey}" (formato esperado: AAAA-MM).`)
  const year = Number(m[1])
  const month = Number(m[2])
  return toISODate(year, month, daysInMonth(year, month))
}

/** Todos os dias corridos de start a end, INCLUSIVE nas duas pontas (vazio se start > end). */
export function eachCalendarDay(start: ISODate, end: ISODate): ISODate[] {
  const a = toDayNumber(start)
  const b = toDayNumber(end)
  const out: ISODate[] = []
  for (let d = a; d <= b; d++) out.push(fromDayNumber(d))
  return out
}
