/**
 * Cache persistente (IndexedDB via idb-keyval) com reserva em memória.
 *
 * Objetivo: abrir o app de novo não refaz dezenas de downloads (preços de 26 anos,
 * CDI diário) e, se a API cair, ainda dá para mostrar a última cópia boa.
 *
 * Regras:
 * - NUNCA lança erro: se o IndexedDB não existir (Node, testes), for bloqueado
 *   (modo privado de alguns navegadores) ou travar, usamos só um Map em memória.
 * - Toda chave recebe o prefixo 'v1:' (versão do formato). Mudou o formato dos
 *   dados guardados? Basta trocar para 'v2:' e o conteúdo antigo é ignorado.
 * - Cada entrada guarda o momento da gravação (storedAt) para quem lê decidir
 *   se ainda está "fresca".
 */
import { clear, createStore, get, set, type UseStore } from 'idb-keyval'

export const CACHE_PREFIX = 'v1:'

/** Alguns navegadores deixam o IndexedDB pendurado para sempre: desistimos após 2 s. */
const IDB_TIMEOUT_MS = 2_000

export interface CacheEntry<T> {
  value: T
  storedAt: number
}

const memory = new Map<string, CacheEntry<unknown>>()

/** undefined = ainda não tentamos abrir; null = IndexedDB indisponível nesta sessão. */
let store: UseStore | null | undefined

function getStore(): UseStore | null {
  if (store !== undefined) return store
  try {
    store = typeof indexedDB === 'undefined' || indexedDB === null ? null : createStore('carteira-lab', 'cache')
  } catch {
    store = null
  }
  return store
}

/** Depois de uma falha do IndexedDB, seguimos só com a memória (evita esperar o tempo limite toda vez). */
function disableIdb(): void {
  store = null
}

function withTimeout<T>(promise: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('IndexedDB não respondeu')), IDB_TIMEOUT_MS)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (err: unknown) => {
        clearTimeout(timer)
        reject(err instanceof Error ? err : new Error(String(err)))
      },
    )
  })
}

function fullKey(key: string): string {
  return key.startsWith(CACHE_PREFIX) ? key : CACHE_PREFIX + key
}

function isEntry(value: unknown): value is CacheEntry<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    'value' in value &&
    typeof (value as { storedAt?: unknown }).storedAt === 'number' &&
    Number.isFinite((value as unknown as { storedAt: number }).storedAt)
  )
}

/**
 * Lê uma entrada. O tipo T NÃO é verificado aqui: quem lê deve validar o conteúdo
 * (ex.: com zod), porque o que está no disco pode ser de uma versão antiga do app.
 */
export async function getCached<T>(key: string): Promise<CacheEntry<T> | null> {
  const k = fullKey(key)
  const inMemory = memory.get(k)
  if (inMemory) return inMemory as CacheEntry<T>

  const idb = getStore()
  if (!idb) return null
  try {
    const stored: unknown = await withTimeout(get(k, idb))
    if (!isEntry(stored)) return null
    memory.set(k, stored)
    return stored as CacheEntry<T>
  } catch {
    disableIdb()
    return null
  }
}

/** Grava uma entrada (memória imediatamente; IndexedDB quando disponível). */
export async function setCached<T>(key: string, value: T): Promise<void> {
  const k = fullKey(key)
  const entry: CacheEntry<T> = { value, storedAt: Date.now() }
  memory.set(k, entry)

  const idb = getStore()
  if (!idb) return
  try {
    await withTimeout(set(k, entry, idb))
  } catch {
    // Cota estourada, modo privado etc.: o dado continua na memória desta sessão
    disableIdb()
  }
}

/** Apaga tudo o que o app guardou (memória e IndexedDB). */
export async function clearCache(): Promise<void> {
  memory.clear()
  const idb = getStore()
  if (!idb) return
  try {
    await withTimeout(clear(idb))
  } catch {
    disableIdb()
  }
}
