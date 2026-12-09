/**
 * Glossário das métricas e conceitos do Carteira Lab.
 *
 * É a fonte única dos textos do botão "?" (componente InfoTip: <InfoTip termo="sharpe" />)
 * e precisa bater com a metodologia descrita na página Sobre e implementada em src/lib/finance:
 * - retornos SIMPLES diários; ano de 252 dias úteis;
 * - volatilidade = desvio-padrão amostral diário × √252;
 * - Sharpe = média do excesso diário sobre o CDI ÷ desvio-padrão do excesso × √252;
 * - fronteira: 10.000 carteiras sorteadas, sem venda a descoberto, retorno médio histórico = média diária × 252.
 *
 * Duas convenções de taxa anual convivem, e cada tela diz qual usa:
 * - COMPOSTA (geométrica): retorno anualizado, CDI e Ibovespa dos cards, retorno real, tabela de rebalanceamento;
 * - MÉDIA DIÁRIA × 252 (aritmética): Sharpe (em todas as telas) e tudo na fronteira eficiente.
 *
 * Linguagem: simples, para quem está começando a investir, sem perder a precisão.
 */

export type TermoId =
  | 'retornoAcumulado'
  | 'retornoAnualizado'
  | 'volatilidade'
  | 'sharpe'
  | 'drawdownMaximo'
  | 'beta'
  | 'correlacao'
  | 'percentualCdi'
  | 'retornoReal'
  | 'patrimonio'
  | 'graficoDrawdown'
  | 'fronteiraEficiente'
  | 'maximoSharpe'
  | 'minimaVariancia'
  | 'retornoMedioHistorico'
  | 'rebalanceamento'
  | 'buyAndHold'
  | 'pesosFinais'
  | 'cdi'
  | 'rendaFixaCdi'
  | 'ibovespa'
  | 'ipca'
  | 'qualidadeDados'
  | 'valorFinal'

export interface TermoGlossario {
  /** Nome exibido no título da explicação */
  titulo: string
  /** Uma frase curta (cabe em legenda de gráfico ou dica rápida) */
  resumo: string
  /** Explicação principal, em 2 ou 3 frases */
  explicacao: string
  /** Como ler o número na prática (lista curta) */
  comoInterpretar: string[]
  /** Fórmula em notação legível (opcional) */
  formula?: string
}

export const GLOSSARIO: Record<TermoId, TermoGlossario> = {
  retornoAcumulado: {
    titulo: 'Retorno acumulado',
    resumo: 'Quanto a carteira rendeu no período inteiro, com os proventos reinvestidos.',
    explicacao:
      'É a variação total do patrimônio do primeiro ao último pregão da simulação. Já inclui dividendos, JCP e rendimentos de FII reinvestidos, além do efeito dos rebalanceamentos escolhidos.',
    comoInterpretar: [
      '+50% significa que R$ 10.000 viraram R$ 15.000.',
      'Compare com o CDI e o Ibovespa do mesmo período: o número sozinho não diz se o resultado foi bom.',
      'Não desconta impostos, taxas nem custos de corretagem.',
    ],
    formula: 'Retorno acumulado = patrimônio final ÷ patrimônio inicial − 1',
  },

  retornoAnualizado: {
    titulo: 'Retorno anualizado',
    resumo: 'O retorno médio por ano, como se a carteira tivesse rendido sempre no mesmo ritmo.',
    explicacao:
      'Converte o retorno acumulado em uma taxa anual equivalente, com juros compostos e 252 dias úteis por ano. Serve para comparar períodos de tamanhos diferentes. O CDI e o Ibovespa ao lado são anualizados da mesma forma.',
    comoInterpretar: [
      '12% a.a. em 3 anos: o patrimônio cresceu como se rendesse 12% a cada ano, de forma composta.',
      'O Sharpe e a fronteira eficiente usam outra conta (média diária × 252, sem compor). Por isso o CDI aparece um pouco menor lá, por exemplo 12,2% em vez de 13,0% a.a.',
      'Em períodos curtos (menos de 1 ano), o número pode exagerar: um mês muito bom, anualizado, parece um ano espetacular.',
      'É uma média: os anos de verdade podem ter sido bem diferentes entre si.',
    ],
    formula: 'Retorno anualizado = (1 + retorno acumulado)^(252 ÷ n) − 1, sendo n o número de pregões',
  },

  volatilidade: {
    titulo: 'Volatilidade',
    resumo: 'O quanto o retorno oscila no dia a dia, em base anual. É a medida de risco mais usada.',
    explicacao:
      'É o desvio-padrão dos retornos diários multiplicado por √252, para ficar na escala de um ano. Quanto maior, mais a carteira sobe e desce no caminho, mesmo que termine no mesmo lugar.',
    comoInterpretar: [
      'Referências: a renda fixa pós-fixada fica perto de 0%; o Ibovespa costuma ficar entre 15% e 30% a.a., conforme o período.',
      'Regra prática: com 20% a.a. de volatilidade, em cerca de 2 a cada 3 anos o resultado fica até 20 pontos percentuais acima ou abaixo da média.',
      'Mede oscilação, não perda definitiva: veja também o drawdown máximo.',
    ],
    formula: 'Volatilidade = desvio-padrão amostral dos retornos diários × √252',
  },

  sharpe: {
    titulo: 'Índice de Sharpe',
    resumo: 'Quanto retorno acima do CDI a carteira entregou para cada unidade de risco.',
    explicacao:
      'Divide o ganho acima da renda fixa (o excesso de retorno sobre o CDI) pela oscilação desse ganho. Ajuda a comparar carteiras com riscos diferentes: não basta render mais, é preciso ver quanto risco foi corrido para isso. Os retornos entram como média diária × 252, sem juros compostos: é a convenção usual do Sharpe e a mesma da fronteira eficiente.',
    comoInterpretar: [
      'O card mostra os dois lados da conta: o retorno médio da carteira e o CDI médio, ambos em média diária × 252. Por não compor, esse CDI fica um pouco abaixo do CDI do card de retorno anualizado (composto).',
      'Acima de 1 costuma ser considerado bom; entre 0 e 1, houve retorno extra, mas modesto para o risco corrido.',
      'Negativo significa que a carteira perdeu para o CDI no período.',
      'Aparece como "—" quando o excesso de retorno não oscila (por exemplo, numa carteira 100% CDI).',
    ],
    formula: 'Sharpe = (retorno médio − CDI médio) ÷ volatilidade do excesso, com médias diárias × 252 e desvio diário × √252',
  },

  drawdownMaximo: {
    titulo: 'Drawdown máximo',
    resumo: 'A maior queda do patrimônio, de um topo até o fundo seguinte.',
    explicacao:
      'Mostra o pior momento para quem tivesse entrado no topo: quanto o patrimônio chegou a cair antes de voltar a subir. Também indicamos a data do topo, a do fundo e se (e quando) a carteira recuperou o valor do topo.',
    comoInterpretar: [
      '−30% significa que, a partir de um topo, R$ 10.000 chegaram a valer R$ 7.000.',
      'Pergunte-se: eu aguentaria ver essa queda sem vender?',
      'Para recuperar uma queda de 30% é preciso subir cerca de 43%; quedas maiores exigem altas ainda maiores.',
    ],
    formula: 'Drawdown no dia = patrimônio do dia ÷ maior patrimônio até o dia − 1; o máximo é o valor mais negativo',
  },

  beta: {
    titulo: 'Beta',
    resumo: 'O quanto a carteira tende a acompanhar os movimentos do Ibovespa.',
    explicacao:
      'Mede a sensibilidade da carteira ao mercado de ações brasileiro, usando os retornos diários da carteira e do Ibovespa no mesmo período.',
    comoInterpretar: [
      'Beta 1: em média, a carteira se move como o Ibovespa.',
      'Beta 0,5: quando o Ibovespa sobe ou cai 1%, a carteira tende a se mover cerca de 0,5% na mesma direção.',
      'Beta perto de 0: a carteira quase não depende da bolsa (comum com muita renda fixa). Negativo: tende a ir na direção oposta.',
    ],
    formula: 'Beta = covariância(carteira, Ibovespa) ÷ variância(Ibovespa)',
  },

  correlacao: {
    titulo: 'Correlação',
    resumo: 'O quanto dois ativos sobem e descem juntos, numa escala de −1 a +1.',
    explicacao:
      'Usamos a correlação de Pearson entre os retornos diários de cada par de ativos. Ativos pouco correlacionados se compensam em parte, e é isso que faz a diversificação reduzir o risco.',
    comoInterpretar: [
      'Perto de +1: andam juntos, então combinar os dois diversifica pouco.',
      'Perto de 0: movimentos praticamente independentes.',
      'Negativa: tendem a ir em direções opostas, o que amortece as quedas da carteira.',
      'A correlação muda com o tempo e costuma subir em crises.',
    ],
    formula: 'Correlação = covariância(A, B) ÷ (desvio-padrão(A) × desvio-padrão(B))',
  },

  percentualCdi: {
    titulo: '% do CDI',
    resumo: 'O retorno acumulado da carteira como percentual do que o CDI rendeu no mesmo período.',
    explicacao:
      'É o jeito como bancos e corretoras costumam comparar investimentos com a renda fixa: divide o retorno acumulado da carteira pelo retorno acumulado do CDI.',
    comoInterpretar: [
      '100% do CDI: rendeu o mesmo que a renda fixa pós-fixada.',
      '150% do CDI: rendeu uma vez e meia o CDI; 80% do CDI: ficou abaixo.',
      'Se a carteira teve prejuízo, o percentual fica negativo.',
      'Não considera o risco: use junto com a volatilidade e o Sharpe.',
    ],
    formula: '% do CDI = retorno acumulado da carteira ÷ retorno acumulado do CDI',
  },

  retornoReal: {
    titulo: 'Retorno real',
    resumo: 'O ganho descontada a inflação (IPCA), ou seja, quanto o poder de compra aumentou.',
    explicacao:
      'Desconta do retorno da carteira a inflação oficial (IPCA) do mesmo período. O IPCA é mensal e sai cerca de dez dias depois do fim do mês; por isso o cálculo vai até o último mês publicado, e o IPCA de meses incompletos é rateado pelos dias corridos.',
    comoInterpretar: [
      'Positivo: o seu dinheiro passou a comprar mais do que no início.',
      'Negativo: mesmo que o saldo tenha subido, ele compra menos do que antes.',
      'Pode cobrir um período um pouco menor que o da simulação, por causa da defasagem do IPCA.',
    ],
    formula: 'Retorno real = (1 + retorno da carteira) ÷ (1 + IPCA acumulado) − 1',
  },

  patrimonio: {
    titulo: 'Evolução do patrimônio',
    resumo: 'Quanto valeria, dia a dia, o valor investido, comparado ao CDI e ao Ibovespa.',
    explicacao:
      'O gráfico mostra a trajetória do valor inicial ao longo do período, com proventos reinvestidos. As linhas do CDI e do Ibovespa partem do mesmo valor inicial, para comparar tudo na mesma base.',
    comoInterpretar: [
      'Linha da carteira acima da do CDI: naquele momento, a carteira ganhava da renda fixa.',
      'Linhas mais "serrilhadas" indicam mais volatilidade.',
      'O caminho importa: duas carteiras podem terminar no mesmo valor com sustos muito diferentes no meio.',
    ],
  },

  graficoDrawdown: {
    titulo: 'Gráfico de drawdown',
    resumo: 'Mostra, a cada dia, quanto a carteira estava abaixo do seu último topo.',
    explicacao:
      'Quando a linha está em 0%, a carteira está no maior valor que já teve até ali. Os "vales" mostram as quedas e quanto tempo elas levaram para ser recuperadas.',
    comoInterpretar: [
      'Vales fundos indicam quedas fortes; vales largos indicam recuperações demoradas.',
      'O ponto mais baixo do gráfico é o drawdown máximo.',
      'Uma carteira que passa pouco tempo longe do 0% teve uma trajetória mais tranquila.',
    ],
  },

  fronteiraEficiente: {
    titulo: 'Fronteira eficiente',
    resumo: 'Mapa de risco × retorno de milhares de combinações possíveis dos ativos da sua carteira.',
    explicacao:
      'Sorteamos 10.000 carteiras com os mesmos ativos e pesos aleatórios (sem venda a descoberto) e calculamos o risco e o retorno médio histórico de cada uma. A borda superior da nuvem é a fronteira eficiente: o maior retorno médio para cada nível de risco.',
    comoInterpretar: [
      'Cada ponto é uma carteira: mais acima, mais retorno médio histórico; mais à direita, mais risco.',
      'Se a sua carteira está bem abaixo da borda, alguma combinação dos mesmos ativos teria dado mais retorno com o mesmo risco no período.',
      'O retorno e o CDI desta tela são a média dos retornos diários × 252 (sem juros compostos), por isso diferem do retorno anualizado dos cards, que é composto.',
      '"Sua carteira" aqui mantém os pesos-alvo o tempo todo, como se fosse rebalanceada todo dia. Por isso o retorno e o Sharpe dela podem diferir um pouco dos da Visão geral, que seguem a regra de rebalanceamento escolhida.',
      'É uma análise do passado: não garante o futuro e muda bastante conforme o período.',
    ],
    formula: 'Risco = √(pesosᵀ × matriz de covariância × pesos) × √252',
  },

  maximoSharpe: {
    titulo: 'Carteira de máximo Sharpe',
    resumo: 'A combinação sorteada com o melhor retorno acima do CDI por unidade de risco.',
    explicacao:
      'Entre as 10.000 carteiras sorteadas, é a que teve o maior Índice de Sharpe no período analisado. Na teoria de carteiras, é a combinação de risco mais eficiente para misturar com a renda fixa.',
    comoInterpretar: [
      'Os pesos dela mostram o que teria funcionado melhor no passado, e não uma recomendação para o futuro.',
      'Costuma se concentrar nos ativos que mais subiram no período, por isso é sensível à janela escolhida.',
    ],
    formula: 'Sharpe = (retorno médio histórico − CDI médio) ÷ risco, com as médias diárias × 252',
  },

  minimaVariancia: {
    titulo: 'Carteira de mínima variância',
    resumo: 'A combinação sorteada com o menor risco (volatilidade).',
    explicacao:
      'Entre as carteiras sorteadas, é a que menos oscilou. Ela aproveita as correlações entre os ativos para reduzir o risco total.',
    comoInterpretar: [
      'Se a sua carteira inclui renda fixa (CDI), a mínima variância tende a colocar quase tudo nela.',
      'Menor risco não significa melhor resultado: confira também o retorno médio histórico.',
    ],
  },

  retornoMedioHistorico: {
    titulo: 'Retorno médio histórico (média diária × 252)',
    resumo: 'A média dos retornos diários do período × 252, sem juros compostos. É a base da fronteira eficiente e do Sharpe.',
    explicacao:
      'É a forma clássica de medir retorno na teoria de carteiras de Markowitz: o retorno de uma combinação de ativos é a média ponderada dos retornos médios de cada um. Por ser uma média aritmética, sem juros compostos, ela difere do retorno anualizado dos cards, que é composto (geométrico). É o que aconteceu em média no passado, não uma previsão.',
    comoInterpretar: [
      'Em ativos voláteis, costuma ficar acima do retorno anualizado dos cards, porque ignora o efeito das oscilações sobre os juros compostos.',
      'Em renda fixa, fica um pouco abaixo, porque não compõe os juros: por exemplo, um CDI de 13,0% a.a. composto aparece como cerca de 12,2% a.a. nesta conta.',
      'Use para comparar pontos dentro do gráfico, não para prever quanto você vai ganhar.',
    ],
    formula: 'Retorno médio histórico = média dos retornos diários × 252',
  },

  rebalanceamento: {
    titulo: 'Rebalanceamento',
    resumo: 'Voltar periodicamente aos pesos-alvo, vendendo o que subiu e comprando o que caiu.',
    explicacao:
      'Com o tempo, os ativos que sobem mais passam a pesar mais na carteira. No rebalanceamento, no último pregão de cada mês, trimestre ou ano (conforme a sua escolha), a carteira volta aos pesos definidos. A simulação não considera custos nem impostos dessas operações.',
    comoInterpretar: [
      'Mantém o nível de risco planejado ao longo do tempo.',
      'Pode render mais ou menos do que não rebalancear: depende do comportamento dos ativos no período.',
      'Na vida real, cada rebalanceamento tem custos e pode gerar imposto.',
    ],
  },

  buyAndHold: {
    titulo: 'Sem rebalanceamento (comprar e segurar)',
    resumo: 'Compra os ativos uma única vez, nos pesos escolhidos, e não mexe mais.',
    explicacao:
      'Os pesos mudam sozinhos com o mercado: o que sobe ganha participação e o que cai perde. É a estratégia mais simples, conhecida em inglês como buy and hold.',
    comoInterpretar: [
      'Veja os pesos finais para entender quanto a carteira se afastou dos pesos iniciais.',
      'Se um ativo subir muito, a carteira fica mais concentrada nele e mais exposta ao risco dele.',
    ],
  },

  pesosFinais: {
    titulo: 'Pesos finais',
    resumo: 'A participação de cada ativo no fim do período, depois das oscilações do mercado.',
    explicacao:
      'Sem rebalanceamento, os pesos se afastam dos pesos-alvo: quem subiu mais passa a pesar mais. Com rebalanceamento, o desvio fica limitado ao que aconteceu desde o último ajuste.',
    comoInterpretar: [
      'Diferença grande entre o peso-alvo e o final indica que a carteira ficou mais concentrada do que o planejado.',
      'É um bom sinal de quando valeria a pena rebalancear na vida real.',
    ],
  },

  cdi: {
    titulo: 'CDI',
    resumo: 'A taxa de referência da renda fixa pós-fixada no Brasil, que anda praticamente junto com a Selic.',
    explicacao:
      'O CDI (taxa DI) é a taxa média dos empréstimos de um dia entre bancos. Muitos CDBs, fundos DI e contas remuneradas rendem um percentual dele. Aqui ele é a taxa livre de risco usada no Sharpe e a base do ativo "Renda fixa pós-fixada (100% do CDI)".',
    comoInterpretar: [
      'A taxa anual aparece de duas formas, sempre indicadas na tela: composta (no retorno anualizado) e como média diária × 252 (no Sharpe e na fronteira eficiente). A segunda fica um pouco menor porque não compõe os juros.',
      'É o mínimo que uma carteira com risco deveria superar para valer a pena.',
      'Rende em todos os dias úteis, inclusive em dias sem pregão na B3 (como 24/12 e 31/12).',
      'Fonte: Banco Central do Brasil (SGS, série 12).',
    ],
  },

  rendaFixaCdi: {
    titulo: 'Renda fixa pós-fixada (100% do CDI)',
    resumo: 'Ativo simulado que rende exatamente o CDI de cada dia.',
    explicacao:
      'Representa aplicações como CDBs de liquidez diária e fundos DI, que rendem perto de 100% do CDI. A simulação não desconta imposto de renda nem taxas.',
    comoInterpretar: [
      'Quase não oscila: reduz a volatilidade e o drawdown da carteira.',
      'Na vida real, os rendimentos pagam imposto de renda, com alíquota que depende do prazo e do tipo de aplicação.',
    ],
  },

  ibovespa: {
    titulo: 'Ibovespa',
    resumo: 'O principal índice de ações da B3, usado aqui como referência da bolsa brasileira.',
    explicacao:
      'Reúne as ações mais negociadas da B3, ponderadas pelo valor de mercado das ações em circulação. É um índice de retorno total, que considera o reinvestimento dos proventos. Também define o calendário de pregões da simulação e é a base do cálculo do beta.',
    comoInterpretar: [
      'Carteira acima do Ibovespa: superou a bolsa brasileira no período.',
      'Dá para investir no índice por meio de ETFs, como o BOVA11 (que cobra taxa de administração).',
    ],
  },

  ipca: {
    titulo: 'IPCA',
    resumo: 'A inflação oficial do Brasil, medida pelo IBGE.',
    explicacao:
      'Mede a variação dos preços de uma cesta de produtos e serviços consumidos pelas famílias. É divulgado todo mês, cerca de dez dias depois do fim do mês, e é usado aqui para calcular o retorno real.',
    comoInterpretar: [
      'Se a carteira rendeu menos que o IPCA, você perdeu poder de compra.',
      'Fonte: Banco Central do Brasil (SGS, série 433), com dados do IBGE.',
    ],
  },

  qualidadeDados: {
    titulo: 'Qualidade dos dados',
    resumo: 'Checagens automáticas que encontram e tratam problemas nos preços históricos.',
    explicacao:
      'Os preços vêm de uma fonte não oficial (Yahoo Finance) e podem ter falhas. Antes dos cálculos, o app procura picos isolados (corrigidos), preços congelados (sinalizados), pregões sem preço (preenchidos com o último preço), proventos implausíveis (descartados) e movimentos extremos reais (mantidos e sinalizados).',
    comoInterpretar: [
      'Nenhum aviso: os dados passaram em todas as checagens.',
      'Aviso de correção: o resultado já considera o ajuste, mas vale conferir o período indicado.',
      'Muitos avisos em um mesmo ativo: trate os números dele com mais cautela.',
    ],
  },

  valorFinal: {
    titulo: 'Valor final',
    resumo: 'Quanto o valor inicial teria se tornado no fim do período, com os proventos reinvestidos.',
    explicacao:
      'É o patrimônio no último pregão da simulação. Não desconta impostos, taxas, corretagem nem a inflação; para o efeito da inflação, veja o retorno real.',
    comoInterpretar: [
      'Compare com quanto o mesmo valor teria rendido no CDI.',
      'É um valor nominal: R$ 1 de hoje não compra o mesmo que R$ 1 do início do período.',
    ],
  },
}
