/**
 * Página "Sobre": o que é, como usar, metodologia dos cálculos, qualidade e fontes
 * dos dados, limitações, aviso legal e autor.
 */
import { ExternalLink } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { GitHubIcon, LinkedInIcon } from '../components/layout/BrandIcons'
import { Container } from '../components/layout/Layout'
import { Alert } from '../components/ui/Alert'
import { buttonClasses } from '../components/ui/buttonStyles'
import { AUTOR } from '../content/autor'

const SECOES = [
  { id: 'o-que-e', titulo: 'O que é' },
  { id: 'como-usar', titulo: 'Como usar' },
  { id: 'metodologia', titulo: 'Metodologia' },
  { id: 'qualidade', titulo: 'Qualidade dos dados' },
  { id: 'fontes', titulo: 'Fontes de dados' },
  { id: 'limitacoes', titulo: 'Limitações' },
  { id: 'aviso-legal', titulo: 'Aviso legal' },
  { id: 'autor', titulo: 'Autor e tecnologia' },
] as const

function Secao({ id, titulo, children }: { id: string; titulo: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-titulo`} className="scroll-mt-24 border-t border-border pt-8 first:border-t-0 first:pt-0">
      <h2 id={`${id}-titulo`} className="text-xl font-semibold tracking-tight text-fg">
        {titulo}
      </h2>
      <div className="mt-4 space-y-4 leading-relaxed text-fg-muted [&_strong]:font-semibold [&_strong]:text-fg">{children}</div>
    </section>
  )
}

/** Bloco de fórmula legível (notação simples, sem LaTeX). */
function Formula({ children }: { children: ReactNode }) {
  return (
    <p className="overflow-x-auto rounded-lg border border-border bg-surface-2 px-4 py-3 font-mono text-sm whitespace-nowrap text-fg">
      {children}
    </p>
  )
}

function Metodo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <h3 className="font-semibold text-fg">{titulo}</h3>
      {children}
    </div>
  )
}

export default function SobrePage() {
  return (
    <Container className="py-10 lg:py-14">
      <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-12">
        <aside className="hidden lg:block">
          <nav aria-label="Nesta página" className="sticky top-24 space-y-1 text-sm">
            <p className="mb-2 text-xs font-semibold tracking-wide text-fg-subtle uppercase">Nesta página</p>
            {SECOES.map((s) => (
              <a key={s.id} href={`#${s.id}`} className="block rounded-md px-2 py-1.5 text-fg-muted hover:bg-surface-2 hover:text-fg">
                {s.titulo}
              </a>
            ))}
          </nav>
        </aside>

        <article className="max-w-3xl space-y-10">
          <header>
            <p className="text-sm font-medium text-brand">Sobre o projeto</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-fg sm:text-4xl">Como o Carteira Lab funciona</h1>
            <p className="mt-3 text-lg text-fg-muted">
              Metodologia dos cálculos, de onde vêm os dados e o que os números significam, explicados sem rodeios.
            </p>
          </header>

          <Secao id="o-que-e" titulo="O que é o Carteira Lab">
            <p>
              Um simulador de carteiras de investimento para o mercado brasileiro. Você monta uma carteira com ações, FIIs, ETFs
              e renda fixa pós-fixada e vê como ela <strong>teria se comportado</strong> no passado: retorno, risco, quedas,
              relação com o Ibovespa e com o CDI, e quais combinações dos mesmos ativos teriam oferecido uma relação risco ×
              retorno melhor.
            </p>
            <p>Todos os cálculos rodam no seu navegador; nada do que você monta é enviado ou guardado em servidor.</p>
          </Secao>

          <Secao id="como-usar" titulo="Como usar">
            <ol className="list-decimal space-y-2 pl-5">
              <li>Comece por uma carteira de exemplo (conservadora, moderada ou arrojada) ou monte a sua do zero.</li>
              <li>Busque ativos pelo ticker ou nome (ex.: PETR4, BOVA11, HGLG11) e inclua, se quiser, a renda fixa 100% do CDI.</li>
              <li>Defina o peso de cada ativo: a soma precisa dar exatamente 100%.</li>
              <li>Escolha o período (1, 3 ou 5 anos, ou datas personalizadas), o valor inicial e a regra de rebalanceamento.</li>
              <li>Explore os resultados. Cada métrica tem um "?" que explica o que ela significa e como interpretá-la.</li>
              <li>Na aba Fronteira eficiente, compare sua carteira com as de máximo Sharpe e de mínima variância e aplique os pesos com um clique.</li>
            </ol>
          </Secao>

          <Secao id="metodologia" titulo="Metodologia">
            <Metodo titulo="Dados diários e calendário">
              <p>
                Usamos preços de fechamento diários e o <strong>calendário de pregões da B3</strong>, extraído da própria série do
                Ibovespa. Se um ativo não teve cotação num pregão, repetimos o último preço (retorno zero no dia). A análise começa
                na primeira data em que todos os ativos têm preço; se isso encurtar o período pedido, o app avisa.
              </p>
            </Metodo>
            <Metodo titulo="Retorno total (proventos reinvestidos)">
              <p>
                Dividendos, JCP e rendimentos de FII entram no cálculo como se fossem reinvestidos no próprio ativo na data ex.
                O índice de retorno total é montado a partir do fechamento (já ajustado por desdobramentos) e dos proventos:
              </p>
              <Formula>r(t) = [ P(t) + D(t) ] ÷ P(t−1) − 1</Formula>
            </Metodo>
            <Metodo titulo="Retornos simples (e não logarítmicos)">
              <p>
                Todo o app usa <strong>retornos simples</strong>. O motivo: só com retornos simples o retorno diário da carteira é
                exatamente a média ponderada dos retornos dos ativos. Retornos logarítmicos somam bem no tempo, mas não entre
                ativos, e exigiriam aproximações.
              </p>
              <Formula>r_carteira(t) = Σ w_i(t) × r_i(t)</Formula>
            </Metodo>
            <Metodo titulo="Anualização (252 dias úteis)">
              <Formula>Retorno anualizado = (1 + R_acumulado)^(252 ÷ n) − 1</Formula>
              <Formula>Volatilidade anualizada = desvio-padrão amostral dos retornos diários × √252</Formula>
              <p>n é o número de pregões (intervalos) da janela. O desvio-padrão é amostral (divisão por n − 1).</p>
              <p>
                <strong>Duas convenções de taxa anual</strong>, sempre indicadas na tela. O retorno anualizado, o CDI e o Ibovespa dos
                cards, o retorno real e a tabela de rebalanceamento são <strong>compostos</strong> (fórmula acima). O Índice de Sharpe e
                a fronteira eficiente usam a <strong>média dos retornos diários × 252</strong>, sem compor, que é a convenção da teoria
                de carteiras. Por não compor, o CDI fica um pouco menor nessa conta: um CDI de 13,0% a.a. composto vira cerca de
                12,2% a.a.
              </p>
              <Formula>Retorno médio = média dos retornos diários × 252</Formula>
            </Metodo>
            <Metodo titulo="Índice de Sharpe">
              <p>
                Usa o CDI de cada dia como taxa livre de risco, calculado sobre o excesso diário de retorno. As médias entram como média
                diária × 252 (sem compor), em todas as telas:
              </p>
              <Formula>Sharpe = média(r − CDI) ÷ desvio-padrão(r − CDI) × √252</Formula>
              <Formula>= (retorno médio − CDI médio) ÷ volatilidade do excesso</Formula>
            </Metodo>
            <Metodo titulo="Drawdown máximo">
              <p>
                Para cada dia medimos a distância do patrimônio até o maior valor já atingido. O drawdown máximo é a maior dessas
                quedas, com as datas do topo, do fundo e da recuperação (ou "ainda não recuperado").
              </p>
              <Formula>DD(t) = W(t) ÷ max(W(0..t)) − 1</Formula>
            </Metodo>
            <Metodo titulo="Beta, correlação e % do CDI">
              <Formula>Beta = cov(r_carteira, r_Ibovespa) ÷ var(r_Ibovespa)</Formula>
              <p>
                A correlação é a de Pearson entre os retornos diários dos ativos. O ativo de renda fixa (CDI) fica fora da
                matriz: seus retornos quase não variam, e a correlação seria ruído. O "% do CDI" divide o retorno acumulado da
                carteira pelo do CDI no mesmo período.
              </p>
            </Metodo>
            <Metodo titulo="CDI, renda fixa e IPCA">
              <p>
                O CDI diário (série 12 do Banco Central) é composto dia a dia. A taxa de cada data rende até o dia útil seguinte;
                por isso os dias com CDI mas <strong>sem pregão na B3</strong> (como 24/12 e 31/12) são somados ao pregão
                seguinte, em vez de descartados. Ignorar esses dias subestimaria o CDI em cerca de 0,1 ponto percentual ao ano.
                O ativo "renda fixa pós-fixada" rende exatamente esse CDI.
              </p>
              <p>
                O retorno real desconta o IPCA mensal (série 433), distribuído pelos dias corridos de cada mês, até o último mês
                já publicado pelo IBGE.
              </p>
            </Metodo>
            <Metodo titulo="Fronteira eficiente (Monte Carlo)">
              <p>
                Sorteamos <strong>10.000 carteiras</strong> com os mesmos ativos (pesos positivos que somam 100%, sem venda a
                descoberto). A semente é fixa, então o resultado se repete. Parte dos sorteios favorece carteiras concentradas,
                para cobrir bem as bordas. Para cada carteira:
              </p>
              <Formula>Retorno médio histórico = Σ w_i × média diária_i × 252 · Risco = √(wᵀ Σ w × 252)</Formula>
              <p>
                O retorno médio histórico da fronteira é uma média aritmética, sem juros compostos, porque só ela é a média ponderada
                exata dos ativos. Por isso difere do retorno anualizado (composto) dos cards: costuma ser maior nos ativos voláteis e
                um pouco menor na renda fixa. O CDI da fronteira e o Sharpe de cada carteira usam a mesma conta. Destacamos a carteira
                de <strong>máximo Sharpe</strong> e a de <strong>mínima variância</strong> entre as sorteadas.
              </p>
            </Metodo>
            <Metodo titulo="Rebalanceamento">
              <p>
                "Sem rebalanceamento" compra os ativos uma vez e deixa os pesos variarem com o mercado. Nas opções mensal,
                trimestral e anual, a carteira volta aos pesos-alvo no fechamento do último pregão de cada período. A simulação
                não considera custos de corretagem nem impostos.
              </p>
            </Metodo>
          </Secao>

          <Secao id="qualidade" titulo="Qualidade dos dados">
            <p>Antes de qualquer cálculo, cada série passa por checagens automáticas:</p>
            <ul className="list-disc space-y-2 pl-5">
              <li>
                <strong>Picos isolados que voltam ao normal</strong>, como um preço que cai 99% e volta no dia seguinte, são
                tratados como erro da fonte e corrigidos com o último preço válido. Só contam saltos acima de 20% e muito fora da
                volatilidade recente do ativo, para não apagar crises reais.
              </li>
              <li>
                <strong>Preços congelados</strong> (o mesmo valor, sem negócios, por 10 pregões ou mais) são sinalizados: o retorno
                nesses dias pode não refletir o mercado.
              </li>
              <li>
                <strong>Lacunas</strong> são preenchidas com o último preço, e <strong>proventos implausíveis</strong> (acima de 25%
                do preço) são descartados.
              </li>
              <li>
                <strong>Movimentos extremos reais</strong> (acima de 25% num dia, sem reversão) são mantidos e sinalizados para
                você conferir.
              </li>
            </ul>
            <p>Os avisos aparecem nos resultados sempre que afetam o período analisado.</p>
          </Secao>

          <Secao id="fontes" titulo="Fontes de dados">
            <Alert variant="warning" title="Os preços vêm do Yahoo Finance, uma fonte NÃO OFICIAL">
              Os preços históricos de ações, FIIs, ETFs e do Ibovespa vêm do Yahoo Finance. É uma fonte gratuita e muito usada,
              mas não oficial: pode conter erros, lacunas ou atrasos e mudar sem aviso. Por isso o app aplica as checagens de
              qualidade descritas acima. Não use estes dados para decisões reais sem conferir em fontes oficiais.
            </Alert>
            <ul className="list-disc space-y-2 pl-5">
              <li>
                <strong>CDI e IPCA:</strong> Sistema Gerenciador de Séries Temporais (SGS) do Banco Central do Brasil, séries 12
                (CDI diário) e 433 (IPCA mensal). Fonte oficial.
              </li>
              <li>
                <strong>Busca de ativos:</strong> brapi.dev (lista de tickers da B3).
              </li>
              <li>
                O código já está preparado para trocar a fonte de preços pela <strong>brapi.dev</strong> (API brasileira, com
                plano pago para históricos longos) apenas por configuração.
              </li>
            </ul>
            <p>Para não sobrecarregar as fontes, os dados ficam em cache no seu navegador e na rede de distribuição da hospedagem.</p>
          </Secao>

          <Secao id="limitacoes" titulo="Limitações">
            <ul className="list-disc space-y-2 pl-5">
              <li>Rentabilidade passada não garante rentabilidade futura.</li>
              <li>
                Viés de sobrevivência: você escolhe ativos que existem hoje, e empresas que quebraram ou saíram da bolsa ficam
                de fora.
              </li>
              <li>Não há custos de corretagem, taxas de administração, spreads nem impostos.</li>
              <li>
                A fronteira eficiente usa médias e covariâncias do passado. Ela é sensível ao período escolhido e não é uma
                previsão.
              </li>
              <li>Os dados de mercado podem conter erros, mesmo após as checagens.</li>
            </ul>
          </Secao>

          <Secao id="aviso-legal" titulo="Aviso legal">
            <p>
              O Carteira Lab é um projeto <strong>educacional</strong> e de portfólio. Nada aqui é recomendação de investimento,
              oferta ou consultoria. O autor não é analista nem consultor registrado na CVM. As carteiras de exemplo são apenas
              ilustrativas. Antes de investir, procure um profissional habilitado e avalie seu perfil e seus objetivos.
            </p>
          </Secao>

          <Secao id="autor" titulo="Autor e tecnologia">
            <div className="rounded-xl border border-border bg-surface p-5">
              <p className="text-lg font-semibold text-fg">{AUTOR.nome}</p>
              <p className="text-sm">{AUTOR.descricao}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <a href={AUTOR.linkedin} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: 'secondary' })}>
                  <LinkedInIcon /> LinkedIn
                </a>
                <a href={AUTOR.github} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: 'secondary' })}>
                  <GitHubIcon /> GitHub
                </a>
                <a href={AUTOR.repositorio} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: 'ghost' })}>
                  Código-fonte <ExternalLink />
                </a>
              </div>
            </div>
            <p>
              Construído com <strong>React</strong>, <strong>TypeScript</strong> e <strong>Vite</strong>, estilizado com{' '}
              <strong>Tailwind CSS</strong>, com gráficos em <strong>Recharts</strong> e canvas e testes unitários em{' '}
              <strong>Vitest</strong>. A fronteira eficiente roda num Web Worker para não travar a tela. Uma única{' '}
              <strong>Vercel Function</strong> busca os preços, aplica as checagens de qualidade e guarda o resultado em cache. Não
              há banco de dados.
            </p>
            <p>
              <Link to="/" className="font-medium text-brand hover:underline">
                Voltar ao simulador →
              </Link>
            </p>
          </Secao>
        </article>
      </div>
    </Container>
  )
}
