import { CircleQuestionMark, X } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { GLOSSARIO, type TermoId } from '../../content/glossario'
import { cn } from './cn'

interface InfoTipCommonProps {
  /** Texto extra no fim do painel (ex.: um link para a metodologia) */
  children?: ReactNode
  size?: 'sm' | 'md'
  /** Substitui o rótulo acessível padrão ("O que é <título>?") */
  label?: string
  className?: string
}

/** Conteúdo vindo do glossário: <InfoTip termo="sharpe" /> (os demais campos, se passados, sobrescrevem) */
export interface InfoTipTermoProps extends InfoTipCommonProps {
  termo: TermoId
  titulo?: string
  resumo?: ReactNode
  explicacao?: ReactNode
  comoInterpretar?: readonly ReactNode[]
  formula?: ReactNode
}

/** Conteúdo explícito: <InfoTip titulo="…" explicacao="…" comoInterpretar={[…]} /> */
export interface InfoTipCustomProps extends InfoTipCommonProps {
  termo?: undefined
  titulo: string
  resumo?: ReactNode
  explicacao: ReactNode
  comoInterpretar?: readonly ReactNode[]
  formula?: ReactNode
}

export type InfoTipProps = InfoTipTermoProps | InfoTipCustomProps

/** 'hover' = aberto pelo mouse (fecha ao sair); 'pinned' = aberto por clique/toque/teclado (fecha com Esc, X ou clique fora) */
type OpenMode = 'hover' | 'pinned'

interface Position {
  sheet: boolean
  top?: number
  left?: number
  maxHeight?: number
}

// Só uma explicação aberta por vez na página inteira
let closeActive: (() => void) | null = null

const HOVER_OPEN_DELAY = 120
const HOVER_CLOSE_DELAY = 160
// Abaixo desta largura (breakpoint "sm" do Tailwind) o painel vira uma folha presa à base da tela
const SHEET_MAX_WIDTH = 640
const VIEWPORT_MARGIN = 12
const GAP = 8

/** "Índice de Sharpe" → "índice de Sharpe"; siglas ("CDI", "IPCA") ficam como estão */
function lowerFirst(text: string): string {
  if (text.length > 1 && text[1] === text[1].toLowerCase() && text[1] !== text[1].toUpperCase()) {
    return text[0].toLowerCase() + text.slice(1)
  }
  return text
}

const TABBABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'

function isVisible(el: HTMLElement): boolean {
  return el.getClientRects().length > 0
}

/** Próximo elemento focável DEPOIS de `anchor` na ordem do documento (ignorando o que está em `exclude`) */
function focusNextAfter(anchor: HTMLElement, exclude: HTMLElement | null) {
  const all = Array.from(document.querySelectorAll<HTMLElement>(TABBABLE)).filter(
    (el) => isVisible(el) && !(exclude && exclude.contains(el)),
  )
  const index = all.indexOf(anchor)
  const next = index >= 0 ? all[index + 1] : undefined
  ;(next ?? anchor).focus()
}

/**
 * Botão "?" com a explicação de uma métrica.
 * - Mouse: abre ao passar o cursor; clicar fixa o painel aberto.
 * - Teclado: Enter/Espaço abre e move o foco para o painel; Esc fecha e devolve o foco ao "?";
 *   Tab a partir do painel segue para o próximo elemento da página.
 * - Toque: tocar abre/fecha; tocar fora fecha. No celular, o painel vira uma folha na base da tela,
 *   sempre dentro da área visível.
 */
export function InfoTip(props: InfoTipProps) {
  const { termo, children, size = 'md', label, className } = props
  const entry = termo ? GLOSSARIO[termo] : undefined
  const titulo = props.titulo ?? entry?.titulo ?? ''
  const resumo = props.resumo ?? entry?.resumo
  const explicacao = props.explicacao ?? entry?.explicacao
  const comoInterpretar = props.comoInterpretar ?? entry?.comoInterpretar
  const formula = props.formula ?? entry?.formula

  const [mode, setMode] = useState<OpenMode | null>(null)
  const [pos, setPos] = useState<Position | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const openTimer = useRef<number | undefined>(undefined)
  const closeTimer = useRef<number | undefined>(undefined)
  const uid = useId().replace(/[^\w-]/g, '')
  const panelId = `explicacao-${uid}`
  const titleId = `explicacao-${uid}-titulo`

  const clearTimers = () => {
    window.clearTimeout(openTimer.current)
    window.clearTimeout(closeTimer.current)
  }

  const close = useCallback((restoreFocus = false) => {
    window.clearTimeout(openTimer.current)
    window.clearTimeout(closeTimer.current)
    setMode(null)
    setPos(null)
    if (restoreFocus) triggerRef.current?.focus()
  }, [])

  // Referência estável usada pelo controle "só uma aberta por vez" (`close` nunca muda de identidade)
  const stableClose = useRef(() => close(false))

  const open = useCallback((next: OpenMode) => {
    window.clearTimeout(openTimer.current)
    window.clearTimeout(closeTimer.current)
    if (closeActive && closeActive !== stableClose.current) closeActive()
    closeActive = stableClose.current
    setMode(next)
  }, [])

  // Ao fechar (ou desmontar), libera o "slot" de explicação aberta
  useEffect(() => {
    if (mode !== null) return
    if (closeActive === stableClose.current) closeActive = null
  }, [mode])
  useEffect(() => {
    const self = stableClose.current
    return () => {
      window.clearTimeout(openTimer.current)
      window.clearTimeout(closeTimer.current)
      if (closeActive === self) closeActive = null
    }
  }, [])

  // ---- Posicionamento -------------------------------------------------------
  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current
    const panel = panelRef.current
    if (!trigger || !panel) return
    const vw = document.documentElement.clientWidth
    const vh = window.innerHeight
    if (vw < SHEET_MAX_WIDTH) {
      setPos((prev) => (prev?.sheet ? prev : { sheet: true }))
      return
    }
    const t = trigger.getBoundingClientRect()
    const width = panel.offsetWidth
    // Altura natural do painel, mesmo que ele já esteja limitado (a área de texto rola por dentro)
    const body = bodyRef.current
    const naturalHeight = body ? panel.offsetHeight - body.clientHeight + body.scrollHeight : panel.offsetHeight
    const spaceBelow = vh - t.bottom - GAP - VIEWPORT_MARGIN
    const spaceAbove = t.top - GAP - VIEWPORT_MARGIN
    // Prefere abrir para baixo; vai para cima só se lá couber melhor
    const below = naturalHeight <= spaceBelow || spaceBelow >= spaceAbove
    const maxHeight = Math.max(160, below ? spaceBelow : spaceAbove)
    const height = Math.min(naturalHeight, maxHeight)
    const top = below ? t.bottom + GAP : t.top - GAP - height
    const centered = t.left + t.width / 2 - width / 2
    const left = Math.min(Math.max(VIEWPORT_MARGIN, centered), vw - VIEWPORT_MARGIN - width)
    setPos((prev) =>
      prev && !prev.sheet && prev.top === top && prev.left === left && prev.maxHeight === maxHeight
        ? prev
        : { sheet: false, top, left, maxHeight },
    )
  }, [])

  // Mede antes de pintar a tela (sem "piscar" na posição errada)
  useLayoutEffect(() => {
    if (mode !== null) updatePosition()
  }, [mode, updatePosition])

  // ---- Efeitos enquanto está aberto -----------------------------------------
  useEffect(() => {
    if (mode === null) return
    let frame = 0
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(updatePosition)
    }
    // Clique/toque fora fecha (o fundo escurecido do celular fecha pelo próprio onClick, para não "vazar" o toque)
    const onPointerDown = (event: globalThis.PointerEvent) => {
      const target = event.target as Node | null
      if (!target) return
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return
      if (target instanceof Element && target.closest('[data-infotip-overlay]')) return
      close(false)
    }
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return
      const focusInside =
        panelRef.current?.contains(document.activeElement) || triggerRef.current === document.activeElement
      close(Boolean(focusInside))
    }
    window.addEventListener('scroll', schedule, true)
    window.addEventListener('resize', schedule)
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule, true)
      window.removeEventListener('resize', schedule)
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [mode, close, updatePosition])

  // Aberto por clique/teclado/toque: o foco vai para o painel (o leitor de tela lê a explicação).
  // Depende só de "já posicionado" (e não da posição), para não roubar o foco a cada rolagem.
  const positioned = pos !== null
  useEffect(() => {
    if (mode === 'pinned' && positioned) panelRef.current?.focus({ preventScroll: true })
  }, [mode, positioned])

  // ---- Interações -------------------------------------------------------------
  const isNarrow = () => document.documentElement.clientWidth < SHEET_MAX_WIDTH

  const onTriggerPointerEnter = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType !== 'mouse' || isNarrow()) return
    window.clearTimeout(closeTimer.current)
    if (mode === null) openTimer.current = window.setTimeout(() => open('hover'), HOVER_OPEN_DELAY)
  }
  const onPointerLeaveAny = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'mouse') return
    window.clearTimeout(openTimer.current)
    if (mode === 'hover') closeTimer.current = window.setTimeout(() => close(false), HOVER_CLOSE_DELAY)
  }
  const onPanelPointerEnter = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse') window.clearTimeout(closeTimer.current)
  }

  const onTriggerClick = () => {
    clearTimers()
    if (mode === 'pinned') close(false)
    else open('pinned')
  }

  const onPanelKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return
    const panel = panelRef.current
    const trigger = triggerRef.current
    if (!panel || !trigger) return
    // O painel fica no fim do <body> (portal): ao sair dele com Tab, voltamos ao ponto da página onde está o "?"
    const focusables = Array.from(panel.querySelectorAll<HTMLElement>(TABBABLE)).filter(isVisible)
    const first = focusables[0]
    const last = focusables[focusables.length - 1]
    const active = document.activeElement
    if (event.shiftKey && (active === panel || active === first)) {
      event.preventDefault()
      close(true)
    } else if (!event.shiftKey && (active === last || focusables.length === 0)) {
      event.preventDefault()
      close(false)
      focusNextAfter(trigger, panel)
    }
  }

  const isOpen = mode !== null
  const accessibleLabel = label ?? `O que é ${lowerFirst(titulo)}?`
  const sheet = pos?.sheet ?? false

  const panelStyle: CSSProperties = sheet
    ? {}
    : {
        top: pos?.top ?? 0,
        left: pos?.left ?? 0,
        maxHeight: pos?.maxHeight,
        // Até medir, fica invisível (o useLayoutEffect mede antes da pintura)
        visibility: pos ? undefined : 'hidden',
      }

  const panel = isOpen ? (
    <>
      {sheet && (
        <div
          data-infotip-overlay=""
          aria-hidden="true"
          className="fixed inset-0 z-50 touch-none bg-overlay animate-fade-in"
          onClick={() => close(true)}
        />
      )}
      <div
        ref={panelRef}
        id={panelId}
        role="dialog"
        aria-modal={sheet || undefined}
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={onPanelKeyDown}
        onPointerEnter={onPanelPointerEnter}
        onPointerLeave={onPointerLeaveAny}
        style={panelStyle}
        className={cn(
          'fixed z-50 flex flex-col overflow-hidden border border-border bg-surface text-left shadow-popover outline-hidden',
          sheet
            ? 'inset-x-0 bottom-0 max-h-[85dvh] rounded-t-2xl pb-[env(safe-area-inset-bottom)] animate-sheet-in'
            : 'w-[22rem] max-w-[calc(100vw-24px)] rounded-xl animate-pop-in',
        )}
      >
        {sheet && <div aria-hidden="true" className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border-strong" />}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border py-2 pr-2 pl-4">
          <p id={titleId} className="py-1.5 text-sm font-semibold text-fg sm:text-[0.9375rem]">
            {titulo}
          </p>
          <button
            type="button"
            onClick={() => close(true)}
            aria-label="Fechar explicação"
            title="Fechar"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-fg-subtle transition-colors hover:bg-surface-2 hover:text-fg sm:size-8"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
        <div
          ref={bodyRef}
          className="flex min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain px-4 py-3 text-sm leading-relaxed"
        >
          {resumo && <p className="font-medium text-fg">{resumo}</p>}
          {explicacao && <p className="text-fg-muted">{explicacao}</p>}
          {formula && (
            <div className="rounded-lg border border-border bg-surface-2 px-3 py-2 font-mono text-xs leading-relaxed break-words text-fg">
              {formula}
            </div>
          )}
          {comoInterpretar && comoInterpretar.length > 0 && (
            <div>
              <p className="text-xs font-semibold tracking-wide text-fg-subtle uppercase">Como interpretar</p>
              <ul className="mt-1.5 flex flex-col gap-1.5">
                {comoInterpretar.map((item, i) => (
                  <li key={i} className="flex gap-2 text-fg-muted">
                    <span aria-hidden="true" className="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-brand" />
                    <span className="min-w-0">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {children && <div className="text-fg-muted">{children}</div>}
        </div>
      </div>
    </>
  ) : null

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={accessibleLabel}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={isOpen ? panelId : undefined}
        onClick={onTriggerClick}
        onPointerEnter={onTriggerPointerEnter}
        onPointerLeave={onPointerLeaveAny}
        className={cn(
          'relative inline-flex shrink-0 items-center justify-center rounded-full align-middle text-fg-subtle transition-colors',
          'hover:text-brand aria-expanded:text-brand focus-visible:outline-offset-1',
          // Área de toque invisível de ~40 px ao redor do ícone pequeno
          "before:absolute before:-inset-3 before:content-['']",
          size === 'sm' ? 'size-4 [&_svg]:size-3.5' : 'size-[1.125rem] [&_svg]:size-4',
          className,
        )}
      >
        <CircleQuestionMark aria-hidden="true" />
      </button>
      {panel && createPortal(panel, document.body)}
    </>
  )
}
