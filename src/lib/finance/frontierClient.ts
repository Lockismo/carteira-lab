/**
 * Cliente da fronteira eficiente: envia o cálculo para um Web Worker (criado sob
 * demanda, um só para o app inteiro) e devolve uma Promise.
 *
 * - Pedidos são correlacionados por id (o worker pode receber vários em sequência).
 * - AbortSignal: cancelar rejeita a Promise com DOMException 'AbortError'. Se não
 *   houver mais nenhum pedido pendente, o worker é encerrado (libera a CPU na hora)
 *   e recriado no próximo pedido.
 * - Sem suporte a Worker (testes em Node, navegador antigo) ou se o worker falhar
 *   (erro ao carregar o módulo, por exemplo), calculamos no thread principal. O
 *   resultado é idêntico, pois a simulação é determinística (semente fixa).
 */
import type { FrontierWorkerRequest, FrontierWorkerResponse } from './extraTypes'
import { simulateFrontier } from './frontier'
import type { FrontierInput, FrontierResult } from './types'

interface Pending {
  input: FrontierInput
  resolve: (result: FrontierResult) => void
  reject: (error: unknown) => void
  cleanup: () => void
}

let worker: Worker | null = null
/** true após uma falha do worker: daí em diante, sempre no thread principal */
let workerBroken = false
let nextId = 1
const pending = new Map<number, Pending>()

function abortError(): DOMException {
  return new DOMException('O cálculo da fronteira eficiente foi cancelado.', 'AbortError')
}

function computeSync(input: FrontierInput, signal?: AbortSignal): Promise<FrontierResult> {
  return new Promise<FrontierResult>((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError())
      return
    }
    try {
      resolve(simulateFrontier(input))
    } catch (error) {
      reject(error)
    }
  })
}

function handleMessage(message: FrontierWorkerResponse): void {
  const p = pending.get(message.id)
  if (!p) return // pedido já cancelado: ignoramos a resposta
  pending.delete(message.id)
  p.cleanup()
  if (message.ok) p.resolve(message.result)
  else p.reject(new Error(message.error))
}

/** O worker falhou: passamos a calcular no thread principal, inclusive os pedidos pendentes. */
function handleWorkerFailure(): void {
  workerBroken = true
  worker?.terminate()
  worker = null
  const entries = [...pending.values()]
  pending.clear()
  for (const p of entries) {
    p.cleanup()
    try {
      p.resolve(simulateFrontier(p.input))
    } catch (error) {
      p.reject(error)
    }
  }
}

function getWorker(): Worker | null {
  if (workerBroken || typeof Worker === 'undefined') return null
  if (worker) return worker
  try {
    // Padrão reconhecido pelo Vite: o worker vira um chunk separado no build
    const w = new Worker(new URL('../../workers/frontier.worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = (event: MessageEvent<FrontierWorkerResponse>) => handleMessage(event.data)
    w.onerror = () => handleWorkerFailure()
    w.onmessageerror = () => handleWorkerFailure()
    worker = w
    return w
  } catch {
    workerBroken = true
    return null
  }
}

/**
 * Calcula a fronteira eficiente fora do thread principal.
 * Rejeita com DOMException 'AbortError' se `signal` for abortado antes da resposta.
 */
export function runFrontier(input: FrontierInput, signal?: AbortSignal): Promise<FrontierResult> {
  if (signal?.aborted) return Promise.reject(abortError())
  const w = getWorker()
  if (!w) return computeSync(input, signal)

  return new Promise<FrontierResult>((resolve, reject) => {
    const id = nextId++
    const onAbort = () => {
      if (!pending.has(id)) return
      pending.delete(id)
      reject(abortError())
      // Ninguém mais espera pelo worker: encerramos o cálculo em andamento
      if (pending.size === 0 && worker) {
        worker.terminate()
        worker = null
      }
    }
    const cleanup = () => signal?.removeEventListener('abort', onAbort)
    pending.set(id, { input, resolve, reject, cleanup })
    signal?.addEventListener('abort', onAbort, { once: true })
    try {
      const request: FrontierWorkerRequest = { id, input }
      w.postMessage(request)
    } catch {
      // Falha ao serializar/enviar: calcula no thread principal
      pending.delete(id)
      cleanup()
      computeSync(input, signal).then(resolve, reject)
    }
  })
}

/** Encerra o worker (se existir) e rejeita os pedidos pendentes. Útil em testes e ao desmontar o app. */
export function disposeFrontierWorker(): void {
  worker?.terminate()
  worker = null
  const entries = [...pending.values()]
  pending.clear()
  for (const p of entries) {
    p.cleanup()
    p.reject(abortError())
  }
}
