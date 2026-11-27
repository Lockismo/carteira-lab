import { Link } from 'react-router'
import { Container } from '../components/layout/Layout'
import { buttonClasses } from '../components/ui/buttonStyles'

export default function NotFoundPage() {
  return (
    <Container className="flex flex-col items-center py-24 text-center">
      <p className="text-sm font-semibold text-brand">Erro 404</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-fg">Página não encontrada</h1>
      <p className="mt-3 max-w-md text-fg-muted">O endereço pode ter mudado ou não existir. Que tal voltar ao simulador?</p>
      <Link to="/" className={buttonClasses({ className: 'mt-8' })}>
        Ir para o simulador
      </Link>
    </Container>
  )
}
