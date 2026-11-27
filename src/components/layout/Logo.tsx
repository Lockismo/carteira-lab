import { cn } from '../ui/cn'

/**
 * Marca do Carteira Lab: quadrado arredondado na cor da marca com uma linha de
 * patrimônio subindo (o mesmo desenho do favicon em public/favicon.svg).
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn('size-8 shrink-0', className)}>
      <rect width="32" height="32" rx="8" fill="var(--cl-brand)" />
      <path d="M7 21.5 12.5 16l4 3.5L25 10" fill="none" stroke="var(--cl-brand-fg)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="25" cy="10" r="2.2" fill="var(--cl-brand-fg)" />
      <path d="M7 25h18" stroke="var(--cl-brand-fg)" strokeOpacity="0.45" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      <LogoMark />
      <span className="text-[1.0625rem] font-semibold tracking-tight text-fg">
        Carteira <span className="text-brand">Lab</span>
      </span>
    </span>
  )
}
