/**
 * Busca de ativos para o autocomplete.
 *
 * Usa o endpoint público da brapi.dev (GET /api/v2/tickers?search=), que NÃO exige token
 * e libera CORS, então o navegador chama direto. Sem token, o limite é ~20 consultas
 * por minuto por IP: a interface faz debounce e aqui guardamos os resultados em memória.
 * Se a brapi falhar, caímos na lista local de ativos populares.
 */
import type { Asset, AssetKind } from '../../types'
import { isAbortError } from './errors'
import { parseJson, timedFetch } from './http'
import { POPULAR_TICKERS } from './popularTickers'
import { BrapiTickersResponseSchema, type BrapiTicker } from './schemas'

/** Mesmo formato aceito pela função /api/historico: PETR4, BOVA11, AAPL34, B5P211. */
const TICKER_PATTERN = /^[A-Z0-9]{4}[0-9]{1,2}$/
const IBOVESPA_ALIASES = new Set(['^BVSP', 'BVSP', '%5EBVSP'])

export const SEARCH_LIMIT = 10
const SEARCH_TIMEOUT_MS = 8_000

export function isValidTickerFormat(t: string): boolean {
  return TICKER_PATTERN.test(t.trim().toUpperCase())
}

/** Normaliza ('petr4.sa' → 'PETR4'; 'bvsp' → '^BVSP') ou devolve null se inválido. */
export function normalizeTicker(raw: string): string | null {
  let t = raw.trim().toUpperCase()
  if (t.endsWith('.SA')) t = t.slice(0, -3)
  if (IBOVESPA_ALIASES.has(t)) return '^BVSP'
  return TICKER_PATTERN.test(t) ? t : null
}

/** Tipo do ativo a partir da classificação da brapi. */
export function toAssetKind(assetType?: string | null, subType?: string | null): AssetKind {
  const type = assetType?.toLowerCase()
  const sub = subType?.toLowerCase()
  if (type === 'stock') return 'acao'
  if (type === 'bdr') return 'bdr'
  if (type === 'fund') {
    if (sub === 'fii') return 'fii'
    if (sub === 'etf') return 'etf'
  }
  return 'outro'
}

/** Nomes da brapi vêm em CAIXA ALTA; deixamos legíveis ("PETROLEO BRASILEIRO" → "Petroleo Brasileiro"). */
function prettyName(name: string): string {
  if (name !== name.toUpperCase()) return name
  const keepUpper = new Set(['S.A.', 'SA', 'FII', 'ETF', 'BDR', 'ON', 'PN', 'II', 'III', 'BTG', 'XP', 'BB', 'CSHG'])
  return name
    .toLowerCase()
    .split(/\s+/)
    .map((w) => (keepUpper.has(w.toUpperCase()) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ')
}

function toAsset(t: BrapiTicker): Asset | null {
  const ticker = t.symbol.trim().toUpperCase().replace(/\.SA$/, '')
  if (!TICKER_PATTERN.test(ticker) || t.isActive === false) return null
  const rawName = t.longName?.trim() || t.name?.trim() || ticker
  return { ticker, name: prettyName(rawName), kind: toAssetKind(t.assetType, t.subType), logoUrl: t.logoUrl ?? null }
}

/** Filtro na lista local: prefixo do ticker primeiro, depois trecho do nome. */
export function searchLocal(query: string): Asset[] {
  const q = query.trim().toUpperCase()
  if (!q) return []
  const byTicker = POPULAR_TICKERS.filter((a) => a.ticker.startsWith(q))
  const byName = POPULAR_TICKERS.filter(
    (a) => !a.ticker.startsWith(q) && (a.ticker.includes(q) || a.name.toUpperCase().includes(q)),
  )
  return [...byTicker, ...byName].slice(0, SEARCH_LIMIT)
}

const memoryCache = new Map<string, Asset[]>()

/**
 * Busca ativos por ticker ou nome. Nunca rejeita por falha da brapi (usa a lista
 * local); só repassa o cancelamento (AbortError) pedido pelo chamador.
 */
export async function searchTickers(query: string, opts: { signal?: AbortSignal } = {}): Promise<Asset[]> {
  const q = query.trim().toUpperCase().replace(/\.SA$/, '')
  if (q.length < 2) return []
  const cached = memoryCache.get(q)
  if (cached) return cached

  try {
    const url = `https://brapi.dev/api/v2/tickers?search=${encodeURIComponent(q)}&limit=${SEARCH_LIMIT}`
    const res = await timedFetch(url, { signal: opts.signal, timeoutMs: SEARCH_TIMEOUT_MS })
    if (!res.ok) return searchLocal(q)
    const parsed = BrapiTickersResponseSchema.safeParse(parseJson(res.text))
    if (!parsed.success) return searchLocal(q)
    const seen = new Set<string>()
    const assets = parsed.data.results.flatMap((t) => {
      const a = toAsset(t)
      if (!a || seen.has(a.ticker)) return []
      seen.add(a.ticker)
      return [a]
    })
    // Resultado vazio da brapi: a lista local ainda pode ajudar (ex.: busca por apelido)
    const result = assets.length > 0 ? assets : searchLocal(q)
    memoryCache.set(q, result)
    return result
  } catch (err) {
    if (isAbortError(err)) throw err
    return searchLocal(q)
  }
}
