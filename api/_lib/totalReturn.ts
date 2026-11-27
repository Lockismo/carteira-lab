/**
 * Série de retorno total (proventos reinvestidos) a partir de fechamento + proventos.
 *
 * Não usamos o "adjclose" do Yahoo porque ele também é corrompido nos erros da
 * fonte (no XPML11, o fator de ajuste salta ×7 em jan/2026). Montamos o índice:
 *
 *   r_t = (P_t + D_t) / P_t−1 − 1      (D_t = proventos com data ex no pregão t)
 *   I_0 = P_0,   I_t = I_t−1 × (1 + r_t)
 *
 * Ou seja: no dia ex o investidor recebe D_t e o reinveste no próprio ativo.
 */
import type { ISODate } from '../../src/types/api.js'

/** Retorno total diário r_t (t ≥ 1); vetor com n − 1 elementos. */
export function dailyTotalReturns(closes: number[], dividends: number[]): number[] {
  const out: number[] = []
  for (let t = 1; t < closes.length; t++) {
    out.push((closes[t] + (dividends[t] ?? 0)) / closes[t - 1] - 1)
  }
  return out
}

/** Índice de retorno total; começa no primeiro fechamento (I_0 = P_0). */
export function totalReturnIndex(closes: number[], dividends: number[]): number[] {
  if (closes.length === 0) return []
  const index = [closes[0]]
  for (let t = 1; t < closes.length; t++) {
    const r = (closes[t] + (dividends[t] ?? 0)) / closes[t - 1] - 1
    index.push(index[t - 1] * (1 + r))
  }
  return index
}

/** Arredonda para 8 algarismos significativos (erro relativo ≤ 5e-9, resposta bem menor). */
export function roundSignificant(value: number, digits = 8): number {
  return Number(value.toPrecision(digits))
}

/** Lista compacta [data, preço] do contrato HTTP. */
export function toPoints(dates: ISODate[], values: number[]): [ISODate, number][] {
  return dates.map((date, i) => [date, roundSignificant(values[i])])
}
