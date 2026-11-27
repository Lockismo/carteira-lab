/**
 * Moldura de todas as páginas: cabeçalho fixo (marca, navegação, tema) e rodapé
 * (aviso legal, fontes de dados, links do autor).
 */
import { Monitor, Moon, Sun } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, NavLink } from 'react-router'
import { AUTOR } from '../../content/autor'
import { useTheme, type ThemePreference } from '../../hooks/useTheme'
import { IconButton } from '../ui/Button'
import { cn } from '../ui/cn'
import { GitHubIcon, LinkedInIcon } from './BrandIcons'
import { Logo } from './Logo'

const CURRENT_YEAR = new Date().getFullYear()

export function Container({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8', className)}>{children}</div>
}

const NEXT_THEME: Record<ThemePreference, ThemePreference> = { claro: 'escuro', escuro: 'sistema', sistema: 'claro' }
const THEME_LABEL: Record<ThemePreference, string> = { claro: 'claro', escuro: 'escuro', sistema: 'do sistema' }

/** Alterna claro → escuro → sistema. */
function ThemeToggle() {
  const { theme, setTheme } = useTheme()
  const icon = theme === 'claro' ? <Sun /> : theme === 'escuro' ? <Moon /> : <Monitor />
  return (
    <IconButton
      aria-label={`Tema ${THEME_LABEL[theme]}. Mudar para tema ${THEME_LABEL[NEXT_THEME[theme]]}`}
      title={`Tema: ${THEME_LABEL[theme]}`}
      icon={icon}
      onClick={() => setTheme(NEXT_THEME[theme])}
    />
  )
}

function NavItem({ to, children }: { to: string; children: ReactNode }) {
  return (
    <NavLink
      to={to}
      end
      className={({ isActive }) =>
        cn(
          'flex h-10 items-center rounded-lg px-3 text-sm font-medium transition-colors',
          isActive ? 'bg-surface-2 text-fg' : 'text-fg-muted hover:bg-surface-2 hover:text-fg',
        )
      }
    >
      {children}
    </NavLink>
  )
}

function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg/85 backdrop-blur supports-[backdrop-filter]:bg-bg/70">
      <Container className="flex h-16 items-center justify-between gap-3">
        <Link to="/" aria-label="Carteira Lab — página inicial" className="rounded-lg">
          <Logo />
        </Link>
        <nav aria-label="Principal" className="flex items-center gap-1">
          <NavItem to="/">Simulador</NavItem>
          <NavItem to="/sobre">Sobre</NavItem>
          <ThemeToggle />
        </nav>
      </Container>
    </header>
  )
}

function Footer() {
  return (
    <footer className="mt-16 border-t border-border bg-surface">
      <Container className="flex flex-col gap-6 py-8 text-sm text-fg-muted md:flex-row md:items-start md:justify-between">
        <div className="max-w-xl space-y-2">
          <p className="font-medium text-fg">Conteúdo educacional. Não é recomendação de investimento.</p>
          <p className="text-xs leading-relaxed">
            Preços: Yahoo Finance (fonte não oficial) · CDI e IPCA: Banco Central do Brasil (SGS) · Busca de ativos: brapi.dev.
            Rentabilidade passada não garante rentabilidade futura.
          </p>
        </div>
        <div className="flex flex-col gap-3 md:items-end">
          <p>
            Feito por <span className="font-medium text-fg">{AUTOR.nome}</span>
          </p>
          <div className="flex gap-2">
            <a
              href={AUTOR.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-10 items-center gap-2 rounded-lg border border-border px-3 hover:bg-surface-2 hover:text-fg"
            >
              <LinkedInIcon /> LinkedIn
            </a>
            <a
              href={AUTOR.github}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-10 items-center gap-2 rounded-lg border border-border px-3 hover:bg-surface-2 hover:text-fg"
            >
              <GitHubIcon /> GitHub
            </a>
          </div>
          <p className="text-xs text-fg-subtle">© {CURRENT_YEAR} Carteira Lab</p>
        </div>
      </Container>
    </footer>
  )
}

export function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2 focus:shadow-popover"
      >
        Pular para o conteúdo
      </a>
      <Header />
      <div id="conteudo" className="flex-1">
        {children}
      </div>
      <Footer />
    </div>
  )
}
