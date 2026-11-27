import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router'
import { Layout } from './components/layout/Layout'

// Páginas carregadas sob demanda (code splitting): o simulador não baixa o código da página Sobre e vice-versa.
const SimuladorPage = lazy(() => import('./pages/SimuladorPage'))
const SobrePage = lazy(() => import('./pages/SobrePage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))

// Vitrines de desenvolvimento (só existem no `npm run dev`; removidas do build de produção)
const DevUiPage = import.meta.env.DEV ? lazy(() => import('./pages/dev/UiPlayground')) : null
const DevChartsPage = import.meta.env.DEV ? lazy(() => import('./pages/dev/ChartsPlayground')) : null

function PageFallback() {
  return <div className="mx-auto max-w-7xl px-4 py-16 text-center text-fg-subtle">Carregando…</div>
}

export default function App() {
  return (
    <Layout>
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/" element={<SimuladorPage />} />
          <Route path="/sobre" element={<SobrePage />} />
          {DevUiPage && <Route path="/dev/ui" element={<DevUiPage />} />}
          {DevChartsPage && <Route path="/dev/graficos" element={<DevChartsPage />} />}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </Layout>
  )
}
