/**
 * Normalização e validação do ticker recebido na query string.
 *
 * Segurança: o ticker vai para a URL do provedor, então só aceitamos o formato
 * de códigos da B3 (4 letras/dígitos + 1 ou 2 dígitos) ou o Ibovespa. Isso impede
 * que a função vire um proxy aberto para qualquer símbolo/caminho.
 */

/** PETR4, VALE3, BOVA11, AAPL34, B5P211 (o mesmo regex é usado no navegador). */
export const TICKER_PATTERN = /^[A-Z0-9]{4}[0-9]{1,2}$/

export const IBOVESPA = '^BVSP'

/** Formas aceitas para o Ibovespa ('%5EBVSP' cobre o "^" codificado duas vezes). */
const IBOVESPA_ALIASES = new Set(['^BVSP', 'BVSP', '%5EBVSP'])

/** Limite generoso: nada válido passa de 10 caracteres, mas evita processar lixo enorme. */
const MAX_RAW_LENGTH = 32

/** Ticker normalizado ('PETR4', '^BVSP') ou null se inválido. */
export function normalizeTicker(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string' || raw.length > MAX_RAW_LENGTH) return null
  let t = raw.trim().toUpperCase()
  if (t.endsWith('.SA')) t = t.slice(0, -3)
  if (IBOVESPA_ALIASES.has(t)) return IBOVESPA
  return TICKER_PATTERN.test(t) ? t : null
}

/** Símbolo no Yahoo Finance: ações/FIIs/ETFs da B3 levam o sufixo '.SA'; o Ibovespa não. */
export function toYahooSymbol(ticker: string): string {
  return ticker === IBOVESPA ? IBOVESPA : `${ticker}.SA`
}
