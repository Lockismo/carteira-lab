/**
 * Busca de ativos com autocomplete (combobox acessível).
 *
 * - Consulta a brapi.dev (sem token) com debounce de 300 ms; se ela falhar, a camada
 *   de dados usa uma lista local de tickers populares.
 * - Se o texto digitado tem formato de ticker da B3 e não aparece na lista, oferecemos
 *   "Adicionar XYZ11" mesmo assim: a existência é confirmada ao buscar os preços.
 * - Teclado: ↑/↓ navegam, Enter adiciona, Esc fecha.
 */
import { Plus, Search } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { ASSET_KIND_LABEL } from '../../content/labels'
import { isValidTickerFormat, searchTickers } from '../../lib/data'
import type { Asset } from '../../types'
import { Badge } from '../ui/Badge'
import { cn } from '../ui/cn'
import { Input } from '../ui/Input'

interface AssetSearchProps {
  /** Tickers já na carteira (aparecem desabilitados) */
  selected: string[]
  onAdd: (asset: Asset) => void
  disabled?: boolean
  /** Mensagem exibida quando `disabled` (ex.: limite de ativos) */
  disabledReason?: string
}

const DEBOUNCE_MS = 300

export function AssetSearch({ selected, onAdd, disabled, disabledReason }: AssetSearchProps) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Asset[]>([])
  const [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  const normalized = query.trim().toUpperCase().replace(/\.SA$/, '')

  // Busca com debounce + cancelamento da busca anterior
  useEffect(() => {
    if (normalized.length < 2) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setLoading(true)
      searchTickers(normalized, { signal: controller.signal })
        .then((list) => {
          setResults(list)
          setActive(0)
        })
        .catch(() => {
          if (!controller.signal.aborted) setResults([])
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false)
        })
    }, DEBOUNCE_MS)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [normalized])

  // Fecha ao clicar fora
  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  // Resultados só valem para buscas com 2+ caracteres (evita mostrar a lista antiga)
  const visibleResults = normalized.length >= 2 ? results : []
  // Opção extra: adicionar o ticker digitado, se tiver formato válido e não estiver na lista
  const showDirect = isValidTickerFormat(normalized) && !visibleResults.some((r) => r.ticker === normalized)
  const options: { asset: Asset; direct: boolean }[] = [
    ...visibleResults.map((asset) => ({ asset, direct: false })),
    ...(showDirect ? [{ asset: { ticker: normalized, name: 'Adicionar pelo ticker', kind: 'outro' as const }, direct: true }] : []),
  ]

  const choose = (asset: Asset) => {
    if (selected.includes(asset.ticker)) return
    onAdd(asset)
    setQuery('')
    setResults([])
    setOpen(false)
    inputRef.current?.focus()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActive((a) => Math.min(a + 1, Math.max(0, options.length - 1)))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => Math.max(a - 1, 0))
    } else if (e.key === 'Enter') {
      const opt = options[active]
      if (open && opt) {
        e.preventDefault()
        choose(opt.asset)
      }
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  const expanded = open && normalized.length >= 2
  const activeId = options[active] ? `${listId}-op-${active}` : undefined

  return (
    <div ref={containerRef} className="relative">
      <Input
        ref={inputRef}
        role="combobox"
        aria-label="Buscar ativo por ticker ou nome"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={expanded ? activeId : undefined}
        placeholder={disabled ? disabledReason : 'Buscar ação, FII ou ETF (ex.: PETR4, HGLG11)'}
        value={query}
        disabled={disabled}
        prefix={<Search aria-hidden="true" />}
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        autoComplete="off"
        spellCheck={false}
        autoCapitalize="characters"
      />
      {expanded && (
        <div
          className="absolute inset-x-0 top-full z-30 mt-1 max-h-80 overflow-y-auto rounded-xl border border-border bg-surface p-1 shadow-popover"
          role="presentation"
        >
          <ul id={listId} role="listbox" aria-label="Ativos encontrados">
            {options.map(({ asset, direct }, i) => {
              const already = selected.includes(asset.ticker)
              return (
                <li
                  key={`${asset.ticker}-${direct ? 'd' : 'r'}`}
                  id={`${listId}-op-${i}`}
                  role="option"
                  aria-selected={i === active}
                  aria-disabled={already || undefined}
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm',
                    i === active && 'bg-surface-2',
                    already && 'cursor-not-allowed opacity-50',
                  )}
                  onPointerDown={(e) => e.preventDefault()}
                  onPointerEnter={() => setActive(i)}
                  onClick={() => choose(asset)}
                >
                  {direct ? (
                    <Plus className="size-4 shrink-0 text-brand" aria-hidden="true" />
                  ) : asset.logoUrl ? (
                    <img src={asset.logoUrl} alt="" className="size-6 shrink-0 rounded-md bg-surface-2 object-contain" loading="lazy" />
                  ) : (
                    <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-md bg-surface-2 text-[10px] font-semibold text-fg-muted">
                      {asset.ticker.slice(0, 2)}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="font-semibold text-fg">{direct ? `Adicionar ${asset.ticker}` : asset.ticker}</span>
                    <span className="block truncate text-xs text-fg-muted">
                      {direct ? 'Não está na lista? Confirmamos ao buscar os preços.' : asset.name}
                    </span>
                  </span>
                  {already ? (
                    <span className="text-xs text-fg-subtle">Na carteira</span>
                  ) : (
                    !direct && <Badge tone="neutral">{ASSET_KIND_LABEL[asset.kind]}</Badge>
                  )}
                </li>
              )
            })}
          </ul>
          {options.length === 0 && (
            <p className="px-3 py-3 text-sm text-fg-muted" role="status">
              {loading ? 'Buscando…' : 'Nenhum ativo encontrado. Confira o ticker (ex.: PETR4, BOVA11, HGLG11).'}
            </p>
          )}
          {options.length > 0 && loading && (
            <p className="px-3 pt-1 pb-2 text-xs text-fg-subtle" role="status">
              Atualizando resultados…
            </p>
          )}
        </div>
      )}
    </div>
  )
}
