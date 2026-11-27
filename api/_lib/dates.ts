/**
 * Datas no fuso de São Paulo (horário da B3).
 *
 * Os timestamps das fontes vêm em segundos UTC (Yahoo: ~10:00 de Brasília; brapi:
 * 00:00 de Brasília). Para descobrir o DIA DE PREGÃO usamos Intl com o fuso
 * 'America/Sao_Paulo', que conhece o horário de verão histórico do Brasil (até 2019).
 * Um deslocamento fixo de −3 h erraria o dia em timestamps próximos da meia-noite
 * nos verões antigos.
 */
import type { ISODate } from '../../src/types/api.js'

const TIME_ZONE = 'America/Sao_Paulo'

// Criar Intl.DateTimeFormat é caro: uma instância para datas e outra para hora.
const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

const hourFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  hour: '2-digit',
  hourCycle: 'h23',
})

/** Monta 'AAAA-MM-DD' a partir das partes (não depende do formato exato do locale). */
function isoFromParts(date: Date): ISODate {
  let year = ''
  let month = ''
  let day = ''
  for (const part of dateFormatter.formatToParts(date)) {
    if (part.type === 'year') year = part.value
    else if (part.type === 'month') month = part.value
    else if (part.type === 'day') day = part.value
  }
  return `${year}-${month}-${day}`
}

/** Timestamp Unix (segundos) → data do pregão em São Paulo ('AAAA-MM-DD'). */
export function toSaoPauloDate(epochSeconds: number): ISODate {
  return isoFromParts(new Date(epochSeconds * 1000))
}

/** Data e hora (0–23) atuais em São Paulo. */
export function saoPauloNow(now: Date): { date: ISODate; hour: number } {
  const hourPart = hourFormatter.formatToParts(now).find((p) => p.type === 'hour')
  return { date: isoFromParts(now), hour: Number(hourPart?.value ?? '0') }
}

/** '2026-01-14' → '14/01/2026' (para as mensagens em português). */
export function formatDateBR(iso: ISODate): string {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}
