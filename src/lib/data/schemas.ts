/**
 * Validação (zod) de tudo o que chega de fora do app: API própria, Banco Central,
 * brapi e o próprio cache (que pode ter sido gravado por uma versão antiga).
 *
 * Princípio: dado inesperado é rejeitado na entrada, antes de chegar aos cálculos.
 */
import { z } from 'zod'
import type { HistoricoResponse, QualityIssue, QualityIssueType } from '../../types'

const ISO_DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

export const IsoDateSchema = z.string().regex(ISO_DATE)

const QUALITY_TYPES = [
  'pico-corrigido',
  'dados-congelados',
  'lacuna-preenchida',
  'provento-descartado',
  'movimento-extremo',
] as const satisfies readonly QualityIssueType[]

export const QualityIssueSchema = z.object({
  type: z.enum(QUALITY_TYPES),
  start: IsoDateSchema,
  end: IsoDateSchema,
  message: z.string().max(1000),
})

/**
 * Avisos de qualidade são informativos: um tipo novo/desconhecido vindo da API não
 * deve derrubar a série inteira, então itens inválidos são simplesmente ignorados.
 */
const QualityListSchema = z.array(z.unknown()).transform((items): QualityIssue[] =>
  items.flatMap((item) => {
    const parsed = QualityIssueSchema.safeParse(item)
    return parsed.success ? [parsed.data] : []
  }),
)

/** Preço de retorno total: número positivo (no zod 4, z.number() já recusa NaN e Infinity). */
const PriceSchema = z.number().positive()

/** Resposta 200 de GET /api/historico (contrato em src/types/api.ts). */
export const HistoricoResponseSchema = z
  .object({
    ticker: z.string().min(1).max(16),
    name: z.string().max(300).nullable(),
    currency: z.string().min(1).max(10),
    source: z.enum(['yahoo', 'brapi']),
    points: z.array(z.tuple([IsoDateSchema, PriceSchema])),
    quality: QualityListSchema,
    generatedAt: z.string().min(1),
  })
  .superRefine((value, ctx) => {
    // Os cálculos supõem ordem cronológica estrita (sem datas repetidas)
    for (let i = 1; i < value.points.length; i++) {
      if (value.points[i][0] <= value.points[i - 1][0]) {
        ctx.addIssue({ code: 'custom', message: `datas fora de ordem na posição ${i}`, path: ['points', i] })
        return
      }
    }
  }) satisfies z.ZodType<HistoricoResponse, unknown>

/** Corpo de erro da API ({ error: { code, message } }). Campos extras são ignorados. */
export const ApiErrorBodySchema = z.object({
  error: z.object({
    code: z.string().min(1).max(64),
    message: z.string().min(1).max(500),
  }),
})

/** Uma observação das séries SGS do Banco Central: {"data":"dd/MM/aaaa","valor":"0.050788"}. */
export const SgsItemSchema = z.object({
  data: z.string(),
  valor: z.union([z.string(), z.number()]),
})

export const SgsResponseSchema = z.array(SgsItemSchema)

/** Erro "sem observações na janela" do SGS (HTTP 404): {"erro":{...,"detail":"Value(s) not found"}}. */
export const SgsNotFoundSchema = z.object({ erro: z.unknown() })

/** Bloco anual do SGS guardado no cache: lista de [data ISO, taxa decimal]. */
export const SgsChunkSchema = z.array(z.tuple([IsoDateSchema, z.number()]))

/**
 * Busca de tickers da brapi (GET /api/v2/tickers?search=). Só os campos usados;
 * quase tudo é opcional porque a API é de terceiros e pode mudar.
 */
export const BrapiTickerSchema = z.object({
  symbol: z.string(),
  name: z.string().nullish(),
  longName: z.string().nullish(),
  assetType: z.string().nullish(),
  subType: z.string().nullish(),
  isActive: z.boolean().nullish(),
  logoUrl: z.string().nullish(),
})

export const BrapiTickersResponseSchema = z.object({
  results: z.array(z.unknown()).transform((items) =>
    items.flatMap((item) => {
      const parsed = BrapiTickerSchema.safeParse(item)
      return parsed.success ? [parsed.data] : []
    }),
  ),
})

export type BrapiTicker = z.infer<typeof BrapiTickerSchema>
