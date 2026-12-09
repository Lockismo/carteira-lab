# Carteira Lab

**Simulador de carteiras de investimento com análise de risco para o mercado brasileiro (B3).**

Monte uma carteira com ações, FIIs, ETFs e renda fixa pós-fixada e veja como ela teria se comportado: retorno, volatilidade, Sharpe, drawdown, beta, correlação entre os ativos, fronteira eficiente e o efeito do rebalanceamento. Tudo com dados históricos reais e comparação com o CDI, o Ibovespa e a inflação.

🔗 **Demo:** **[carteiralab.vercel.app](https://carteiralab.vercel.app)** · 👤 **Autor:** João Rosauro Tosta de Andrade ([LinkedIn](https://www.linkedin.com/in/joaorosauro/))

![Visão geral do simulador](docs/screenshots/visao-geral.png)

| Fronteira eficiente (modo escuro) | Celular |
|---|---|
| ![Fronteira eficiente](docs/screenshots/fronteira-escuro.png) | ![Versão para celular](docs/screenshots/celular.png) |

![Comparação de rebalanceamento](docs/screenshots/rebalanceamento.png)

---

## O que o app faz

- **Monta a carteira**: busca de ativos da B3 com autocomplete, pesos em % com validação de 100%, renda fixa "100% do CDI" como ativo e três carteiras de exemplo (conservadora, moderada e arrojada).
- **Escolhe a janela**: 1, 3 ou 5 anos ou datas personalizadas, com o valor inicial investido.
- **Calcula as métricas**: retorno acumulado e anualizado, volatilidade, **Sharpe** (CDI como taxa livre de risco), **drawdown máximo** (com topo, fundo e recuperação), **beta** contra o Ibovespa, % do CDI e retorno real (acima do IPCA).
- **Mostra os gráficos**: patrimônio da carteira contra CDI, Ibovespa e inflação; drawdown no tempo; **heatmap de correlação**.
- **Traça a fronteira eficiente**: 10.000 carteiras por Monte Carlo, destacando a sua, a de **máximo Sharpe** e a de **mínima variância**, com botão para **aplicar os pesos ótimos**.
- **Compara o rebalanceamento**: sem rebalancear contra rebalancear mensal, trimestral ou anualmente.
- **Explica cada métrica** com um "?" em linguagem simples.
- **Checa a qualidade dos dados** e avisa quando a fonte tem erros.

## Stack

| Camada | Tecnologia |
|---|---|
| Interface | React 19, TypeScript 7, Vite 8, Tailwind CSS 4 (tema claro/escuro), React Router 8 |
| Gráficos | Recharts 3 + canvas/SVG próprio (fronteira eficiente e heatmap) |
| Dados | TanStack Query, zod (validação das respostas), IndexedDB (cache no navegador) |
| Cálculo | Módulos TypeScript puros; a fronteira eficiente roda num **Web Worker** |
| Backend | Uma única **Vercel Function** (`/api/historico`), sem banco de dados |
| Qualidade | **Vitest: 171 testes** (cálculos conferidos contra exemplos feitos à mão), oxlint |

## Arquitetura

```
Navegador (React)
 ├─ Busca de ativos ─────────────► brapi.dev (endpoint público, sem token)
 ├─ CDI (série 12) e IPCA (433) ─► Banco Central / SGS (direto do navegador)
 ├─ Preços + Ibovespa ───────────► /api/historico (Vercel Function)
 │                                   ├─ aceita só tickers no formato da B3 (não é proxy aberto)
 │                                   ├─ Yahoo Finance (padrão) ou brapi.dev (token só no servidor)
 │                                   ├─ checagens de qualidade + retorno total
 │                                   └─ resposta compacta, cache de 12 h na CDN
 ├─ Cache local (IndexedDB): anos fechados ficam guardados; o resto expira
 └─ Motor de cálculo (src/lib/finance) + Web Worker da fronteira
```

```
api/historico.ts          função serverless (única peça de backend)
api/_lib/                 provedores (Yahoo, brapi), pipeline de qualidade, retorno total
src/lib/finance/          alinhamento B3×CDI, métricas, rebalanceamento, fronteira, testes
src/lib/data/             clientes da API e do Banco Central, cache, busca, erros em PT
src/components/           ui (design system), charts, portfolio, results, layout
src/pages/                Simulador e Sobre
```

## Metodologia (resumo)

A metodologia completa, com fórmulas, está na página **Sobre** do app.

- **Retornos simples** diários em todos os cálculos. Só com eles o retorno da carteira é exatamente a média ponderada dos ativos; retornos logarítmicos não somam entre ativos.
- **252 dias úteis** por ano, no calendário de pregões da B3 (vindo do próprio Ibovespa).
- **Retorno total**: dividendos, JCP e rendimentos de FII reinvestidos, `r(t) = [P(t) + D(t)] / P(t−1) − 1`.
- **Anualizado** = `(1 + R)^(252/n) − 1` (composto). **Volatilidade** = desvio-padrão amostral × √252.
- **Sharpe** = média do excesso diário sobre o CDI ÷ desvio-padrão do excesso × √252.
- **Duas convenções de taxa anual, rotuladas em cada tela**: o retorno anualizado e o CDI/Ibovespa dos cards são **compostos**; o Sharpe e a fronteira eficiente usam a **média diária × 252** (aritmética, a convenção de Markowitz, a única linear nos pesos). Por isso o mesmo CDI aparece como, por exemplo, 13,0% a.a. composto e 12,2% a.a. na média diária; o card do Sharpe mostra o CDI médio usado na conta e a legenda da fronteira mostra os dois números lado a lado.
- **Beta** = `cov(carteira, Ibovespa) / var(Ibovespa)`. **Drawdown** = `W(t)/max(W) − 1`.
- **CDI**: composto dia a dia. Os dias com CDI mas **sem pregão** (24/12 e 31/12) entram no pregão seguinte, em vez de serem descartados; ignorá-los subestimaria o CDI em cerca de 0,1 p.p. ao ano.
- **Fronteira eficiente**: 10.000 carteiras com semente fixa e amostragem de Dirichlet mista (cobre melhor as bordas do simplex), sem venda a descoberto, com μ (retorno médio histórico) e Σ históricos anualizados.
- **Rebalanceamento** no último pregão de cada mês, trimestre ou ano, sem custos nem impostos.

## Decisões técnicas que valem destacar

- **Qualidade dos dados.** O Yahoo Finance é gratuito, mas tem erros reais. Encontrei, por exemplo, o XPML11 cotado a R$ 1,07 (em vez de R$ 109) por três pregões e ETFs de renda fixa com o preço congelado por 3 anos. A função detecta e trata esses casos:
  - corrige picos que se revertem, mas só quando o salto é mais de 10 desvios-padrão fora da volatilidade recente, para não apagar crises reais como março de 2020;
  - sinaliza preços congelados e movimentos extremos;
  - monta o retorno total a partir de fechamento + proventos, porque o "preço ajustado" do Yahoo também vem corrompido nesses casos.
- **Segurança.** O token da brapi (se usado) fica só no servidor; variáveis `VITE_*` iriam para o JavaScript público. A função valida o ticker antes de montar a URL da fonte.
- **Desempenho.** A nuvem de 10.000 pontos é desenhada em `<canvas>`, com os destaques em SVG acessível. O cálculo roda num Web Worker, e as séries longas são reduzidas preservando mínimos e máximos.
- **Acessibilidade e celular.** Os componentes usam HTML semântico e funcionam pelo teclado. O contraste segue o WCAG AA nos dois temas e a paleta dos gráficos foi validada para daltonismo. O layout foi testado a 390 px de largura.

## Como rodar no seu computador

Pré-requisitos: **Node.js 22.22+** (recomendado 26 LTS) e Git.

```powershell
npm install
npm run dev        # abre em http://localhost:5173 (a função /api roda junto)
npm run test:run   # 171 testes
npm run build      # build de produção
```

> Windows: se o PowerShell bloquear o `npm`, rode uma vez `Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser`.

### Variáveis de ambiente (opcionais)

| Variável | Padrão | Uso |
|---|---|---|
| `PRICE_PROVIDER` | `yahoo` | Fonte dos preços: `yahoo` ou `brapi` |
| `BRAPI_TOKEN` | — | Token da brapi.dev (necessário com `brapi`; plano Pro para 5+ anos) |

Copie `.env.example` para `.env.local`. As variáveis **não** têm prefixo `VITE_` de propósito: elas ficam só no servidor.

## Deploy

Passo a passo para iniciantes (GitHub + Vercel, gratuito) em **[DEPLOY.md](DEPLOY.md)**.

## Fontes de dados e aviso

- **Preços** de ações, FIIs, ETFs e do Ibovespa: **Yahoo Finance, uma fonte não oficial**. O código já permite trocar para a brapi.dev apenas por configuração.
- **CDI e IPCA**: Banco Central do Brasil (SGS), séries 12 e 433.
- **Busca de ativos**: brapi.dev.

> Projeto educacional. **Não é recomendação de investimento.** Rentabilidade passada não garante rentabilidade futura.
