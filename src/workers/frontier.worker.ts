/**
 * Web Worker (módulo) da fronteira eficiente.
 *
 * A simulação de Monte Carlo (10 mil carteiras × k² operações) roda fora do thread
 * principal para a interface não "travar" enquanto o usuário mexe nos pesos.
 * Protocolo: recebe { id, input } e responde { id, ok: true, result } ou
 * { id, ok: false, error }. Os três Float64Array da nuvem são TRANSFERIDOS (sem cópia).
 *
 * Observação de tipos: o tsconfig do app usa a lib DOM (não WebWorker); por isso
 * `self` é tipado como Window, mas em runtime é o DedicatedWorkerGlobalScope —
 * postMessage(msg, { transfer }) tem a mesma forma nos dois.
 */
import type { FrontierWorkerRequest, FrontierWorkerResponse } from '../lib/finance/extraTypes'
import { simulateFrontier } from '../lib/finance/frontier'
import type { FrontierResult } from '../lib/finance/types'

self.onmessage = (event: MessageEvent<FrontierWorkerRequest>) => {
  const { id, input } = event.data
  let result: FrontierResult
  try {
    result = simulateFrontier(input)
  } catch (error) {
    const response: FrontierWorkerResponse = {
      id,
      ok: false,
      error: error instanceof Error ? error.message : 'Erro desconhecido ao calcular a fronteira eficiente.',
    }
    self.postMessage(response)
    return
  }
  const response: FrontierWorkerResponse = { id, ok: true, result }
  self.postMessage(response, {
    transfer: [result.risk.buffer as ArrayBuffer, result.ret.buffer as ArrayBuffer, result.sharpe.buffer as ArrayBuffer],
  })
}
