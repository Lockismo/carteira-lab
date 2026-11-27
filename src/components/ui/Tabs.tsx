import {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { cn } from './cn'

export type TabsVariant = 'line' | 'pill'

interface TabsContextValue {
  value: string
  select: (value: string) => void
  baseId: string
  variant: TabsVariant
}

const TabsContext = createContext<TabsContextValue | null>(null)

function useTabsContext(component: string): TabsContextValue {
  const ctx = useContext(TabsContext)
  if (!ctx) throw new Error(`<${component}> precisa estar dentro de <Tabs>`)
  return ctx
}

// ids HTML seguros a partir do valor da aba (que pode ter espaços, acentos etc.)
function safeId(value: string): string {
  return value.replace(/[^\w-]/g, '_')
}
const tabId = (base: string, value: string) => `${base}-aba-${safeId(value)}`
const panelId = (base: string, value: string) => `${base}-painel-${safeId(value)}`

export interface TabsProps<T extends string> {
  /** Aba selecionada (controlado) */
  value: T
  onValueChange: (value: T) => void
  variant?: TabsVariant
  className?: string
  children: ReactNode
}

/**
 * Abas acessíveis (padrão WAI-ARIA "tabs" com ativação automática).
 * Uso:
 * <Tabs value={aba} onValueChange={setAba}>
 *   <TabList aria-label="Análises">
 *     <Tab value="patrimonio">Patrimônio</Tab>
 *     <Tab value="risco">Risco</Tab>
 *   </TabList>
 *   <TabPanel value="patrimonio">…</TabPanel>
 *   <TabPanel value="risco">…</TabPanel>
 * </Tabs>
 * Teclado: ←/→ trocam de aba, Home/End vão para a primeira/última; Tab entra no painel.
 */
export function Tabs<T extends string>({ value, onValueChange, variant = 'line', className, children }: TabsProps<T>) {
  const baseId = safeId(useId())
  const ctx = useMemo<TabsContextValue>(
    // O contexto guarda string; o valor emitido é sempre um dos `value` das <Tab> (do tipo T)
    () => ({ value, select: (v) => onValueChange(v as T), baseId: `abas${baseId}`, variant }),
    [value, onValueChange, baseId, variant],
  )
  return (
    <TabsContext.Provider value={ctx}>
      <div className={cn('flex min-w-0 flex-col', className)}>{children}</div>
    </TabsContext.Provider>
  )
}

export interface TabListProps extends Omit<ComponentProps<'div'>, 'role'> {
  /** Obrigatório (ou aria-labelledby): nome do conjunto de abas para leitores de tela */
  'aria-label'?: string
  'aria-labelledby'?: string
  /** Conteúdo fixo à direita da lista (ex.: um botão) — fica fora da área rolável */
  end?: ReactNode
}

export function TabList({ className, children, end, onKeyDown, ...props }: TabListProps) {
  const { variant } = useTabsContext('TabList')

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event)
    if (event.defaultPrevented) return
    const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End']
    if (!keys.includes(event.key)) return
    const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)'))
    if (tabs.length === 0) return
    const current = tabs.findIndex((t) => t === document.activeElement)
    let next = current
    if (event.key === 'ArrowRight') next = current < 0 ? 0 : (current + 1) % tabs.length
    else if (event.key === 'ArrowLeft') next = current < 0 ? tabs.length - 1 : (current - 1 + tabs.length) % tabs.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = tabs.length - 1
    event.preventDefault()
    // Ativação automática: focar a aba já a seleciona (o painel é leve de trocar)
    tabs[next].focus()
    tabs[next].click()
  }

  return (
    <div className={cn('flex min-w-0 items-center gap-2', variant === 'line' && 'border-b border-border')}>
      <div
        role="tablist"
        aria-orientation="horizontal"
        onKeyDown={handleKeyDown}
        className={cn(
          // Rolável na horizontal no celular, sem barra visível; "relative" para medir a posição das abas
          'relative flex min-w-0 flex-1 overflow-x-auto scrollbar-none',
          variant === 'line' ? '-mb-px gap-1 sm:gap-2' : 'gap-1 rounded-lg border border-border bg-surface-2 p-1',
          className,
        )}
        {...props}
      >
        {children}
      </div>
      {end && <div className="flex shrink-0 items-center gap-2 pb-1">{end}</div>}
    </div>
  )
}

export interface TabProps extends Omit<ComponentProps<'button'>, 'value' | 'role'> {
  value: string
  icon?: ReactNode
  /** Contador ou selo ao lado do rótulo (ex.: número de avisos) */
  badge?: ReactNode
}

export function Tab({ value, icon, badge, className, children, onClick, disabled, ...props }: TabProps) {
  const { value: selected, select, baseId, variant } = useTabsContext('Tab')
  const isSelected = selected === value
  const ref = useRef<HTMLButtonElement>(null)

  // Mantém a aba selecionada visível quando a lista rola na horizontal (celular).
  // Rola só o contêiner das abas, nunca a página.
  useEffect(() => {
    const el = ref.current
    const list = el?.parentElement
    if (!el || !list || !isSelected || list.scrollWidth <= list.clientWidth) return
    const left = el.offsetLeft
    const right = left + el.offsetWidth
    const margin = 24
    if (left < list.scrollLeft) list.scrollTo({ left: Math.max(0, left - margin) })
    else if (right > list.scrollLeft + list.clientWidth) list.scrollTo({ left: right - list.clientWidth + margin })
  }, [isSelected])

  return (
    <button
      ref={ref}
      type="button"
      role="tab"
      id={tabId(baseId, value)}
      aria-selected={isSelected}
      // Só a aba ativa aponta para o painel: os painéis inativos normalmente nem estão montados
      aria-controls={isSelected ? panelId(baseId, value) : undefined}
      // "Roving tabindex": só a aba selecionada entra na ordem do Tab; as setas navegam entre elas
      tabIndex={isSelected ? 0 : -1}
      disabled={disabled}
      onClick={(event) => {
        onClick?.(event)
        if (!event.defaultPrevented && !isSelected) select(value)
      }}
      className={cn(
        'inline-flex shrink-0 items-center justify-center gap-2 text-sm font-medium whitespace-nowrap select-none',
        'transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
        variant === 'line'
          ? cn(
              'h-11 border-b-2 px-2 focus-visible:outline-offset-[-2px] sm:px-3',
              isSelected ? 'border-brand text-fg' : 'border-transparent text-fg-muted hover:border-border-strong hover:text-fg',
            )
          : cn(
              'h-10 rounded-md px-3 sm:h-8',
              isSelected ? 'bg-surface text-fg shadow-raised ring-1 ring-border dark:bg-surface-3' : 'text-fg-muted hover:text-fg',
            ),
        className,
      )}
      {...props}
    >
      {icon && <span aria-hidden="true">{icon}</span>}
      {children}
      {badge}
    </button>
  )
}

export interface TabPanelProps extends Omit<ComponentProps<'div'>, 'role'> {
  value: string
  /** Mantém o painel montado (escondido) quando não está ativo. Padrão: desmonta (gráficos medem o tamanho ao montar). */
  keepMounted?: boolean
}

export function TabPanel({ value, keepMounted, className, children, ...props }: TabPanelProps) {
  const { value: selected, baseId } = useTabsContext('TabPanel')
  const isSelected = selected === value
  if (!isSelected && !keepMounted) return null
  return (
    <div
      role="tabpanel"
      id={panelId(baseId, value)}
      aria-labelledby={tabId(baseId, value)}
      hidden={!isSelected}
      // Painel focável: quem navega por teclado chega ao conteúdo com Tab logo após a aba
      tabIndex={0}
      className={cn('min-w-0 pt-4 focus-visible:rounded-lg focus-visible:outline-offset-4', className)}
      {...props}
    >
      {children}
    </div>
  )
}
