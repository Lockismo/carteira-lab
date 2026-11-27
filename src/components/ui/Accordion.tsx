import { ChevronDown } from 'lucide-react'
import type { ComponentProps, ReactNode, SyntheticEvent } from 'react'
import { cn } from './cn'

export interface DisclosureProps extends Omit<ComponentProps<'details'>, 'title' | 'onToggle'> {
  /** Texto do cabeçalho clicável */
  title: ReactNode
  /** Texto menor abaixo do título (ex.: resumo do conteúdo) */
  subtitle?: ReactNode
  /** Ícone à esquerda do título */
  icon?: ReactNode
  /** Aberto na primeira renderização (não controlado) */
  defaultOpen?: boolean
  /** Controle externo (opcional): use junto com onOpenChange */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Sem borda própria (para usar dentro de <Accordion>, que já desenha as divisórias) */
  bare?: boolean
  contentClassName?: string
}

/**
 * Bloco expansível ("mostrar mais") com <details>/<summary> nativos:
 * funciona com teclado (Enter/Espaço), é anunciado como "recolhido/expandido"
 * pelos leitores de tela e a busca do navegador (Ctrl+F) encontra o texto escondido.
 */
export function Disclosure({
  title,
  subtitle,
  icon,
  defaultOpen,
  open,
  onOpenChange,
  bare,
  className,
  contentClassName,
  children,
  ...props
}: DisclosureProps) {
  const handleToggle = (event: SyntheticEvent<HTMLDetailsElement>) => {
    onOpenChange?.(event.currentTarget.open)
  }
  return (
    <details
      {...props}
      open={open ?? defaultOpen}
      onToggle={handleToggle}
      className={cn('group min-w-0', !bare && 'rounded-xl border border-border bg-surface shadow-card', className)}
    >
      <summary
        className={cn(
          'flex min-h-12 items-center gap-3 rounded-xl px-4 py-3 text-left select-none sm:px-5',
          'transition-colors hover:bg-surface-2/60 focus-visible:outline-offset-[-2px]',
          bare && 'px-0 sm:px-0 hover:bg-transparent',
        )}
      >
        {icon && (
          <span aria-hidden="true" className="flex shrink-0 text-fg-subtle [&_svg]:size-5">
            {icon}
          </span>
        )}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-medium text-fg">{title}</span>
          {subtitle && <span className="text-sm text-fg-muted">{subtitle}</span>}
        </span>
        <ChevronDown
          aria-hidden="true"
          className="size-5 shrink-0 text-fg-subtle transition-transform duration-200 group-open:rotate-180"
        />
      </summary>
      <div className={cn('pb-4 text-sm leading-relaxed text-fg-muted sm:pb-5', bare ? 'px-0' : 'px-4 sm:px-5', contentClassName)}>
        {children}
      </div>
    </details>
  )
}

export interface AccordionProps extends ComponentProps<'div'> {
  children: ReactNode
}

/**
 * Lista de <Disclosure bare> dentro de um cartão, separados por divisórias.
 * Ex.: <Accordion><Disclosure bare title="…">…</Disclosure>…</Accordion>
 * Para abrir só um por vez, dê o mesmo `name` a todos os Disclosure (recurso nativo do <details>).
 */
export function Accordion({ className, ...props }: AccordionProps) {
  return (
    <div
      className={cn(
        'min-w-0 divide-y divide-border rounded-xl border border-border bg-surface px-4 shadow-card sm:px-5',
        className,
      )}
      {...props}
    />
  )
}
