import '@fontsource-variable/inter'
import './index.css'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import App from './App'
import { ThemeProvider } from './hooks/useTheme'

/**
 * TanStack Query cuida de loading/erro/novas tentativas das requisições.
 * A persistência entre visitas é feita pelo cache em IndexedDB (src/lib/data/cache.ts),
 * então aqui basta um cache em memória generoso.
 */
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 60, // 1 h
      gcTime: 1000 * 60 * 60 * 6, // 6 h
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
)
