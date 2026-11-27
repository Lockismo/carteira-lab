import type { ReactNode } from 'react'

// PROVISÓRIO — será substituído pelo layout definitivo (cabeçalho, navegação, tema, rodapé).
export function Layout({ children }: { children: ReactNode }) {
  return <div className="min-h-dvh">{children}</div>
}
