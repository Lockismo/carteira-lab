/**
 * Contrato HTTP entre o front-end e a Vercel Function `/api/historico`.
 *
 * Este arquivo só contém TIPOS (nada é executado), por isso pode ser importado
 * tanto pelo navegador (src/) quanto pela função serverless (api/).
 */

/** Data no formato ISO 'AAAA-MM-DD' (dia de pregão, horário de Brasília). */
export type ISODate = string

/** Fonte de onde a função buscou os preços. */
export type DataSource = 'yahoo' | 'brapi'

/**
 * Problemas de qualidade detectados (e, quando possível, corrigidos) nos dados brutos.
 * - pico-corrigido: preço absurdo isolado que volta ao normal (ex.: R$ 109 → R$ 1,07 → R$ 109); substituído pelo último preço válido
 * - dados-congelados: sequência longa de preços idênticos com volume zero (fonte parou de atualizar)
 * - lacuna-preenchida: pregão sem preço; repetido o último preço válido (retorno zero no dia)
 * - provento-descartado: provento implausível (maior que um limite % do preço) ignorado
 * - movimento-extremo: variação diária muito grande que NÃO volta (mantida, mas sinalizada)
 */
export type QualityIssueType =
  | 'pico-corrigido'
  | 'dados-congelados'
  | 'lacuna-preenchida'
  | 'provento-descartado'
  | 'movimento-extremo'

export interface QualityIssue {
  type: QualityIssueType
  /** Primeiro pregão afetado */
  start: ISODate
  /** Último pregão afetado (igual a start quando é um único dia) */
  end: ISODate
  /** Explicação curta em português, pronta para exibir ao usuário */
  message: string
}

/**
 * Resposta 200 de GET /api/historico?ticker=XXXX
 *
 * `points` é uma lista compacta de [data, preço de retorno total], em ordem
 * cronológica. O "preço de retorno total" já embute proventos reinvestidos
 * (dividendos, JCP, rendimentos de FII) e desdobramentos/grupamentos — portanto
 * a variação entre dois pontos é o retorno total do período.
 */
export interface HistoricoResponse {
  ticker: string
  name: string | null
  currency: string
  source: DataSource
  points: [ISODate, number][]
  quality: QualityIssue[]
  /** Momento (ISO 8601) em que a função montou a resposta */
  generatedAt: string
}

export type ApiErrorCode =
  | 'TICKER_INVALIDO'
  | 'TICKER_NAO_ENCONTRADO'
  | 'SEM_DADOS'
  | 'FONTE_INDISPONIVEL'
  | 'CONFIGURACAO'
  | 'METODO_NAO_PERMITIDO'
  | 'ERRO_INTERNO'

/** Corpo das respostas de erro (4xx/5xx) da função */
export interface ApiErrorBody {
  error: {
    code: ApiErrorCode
    /** Mensagem em português, pronta para o usuário */
    message: string
  }
}
