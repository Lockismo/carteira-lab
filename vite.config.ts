/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

/**
 * Servidor local das Vercel Functions (pasta /api).
 *
 * Em produção a Vercel executa cada arquivo de /api como uma função serverless.
 * No `npm run dev`, este plugin faz o mesmo papel: intercepta /api/<nome> e
 * executa o handler `export default { fetch(request) }` de api/<nome>.ts.
 * Assim o mesmo código roda localmente e na Vercel, sem precisar do `vercel dev`.
 */
function vercelApiDev(): Plugin {
  return {
    name: 'carteira-lab:api-dev',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !req.url.startsWith('/api/')) return next()
        const url = new URL(req.url, 'http://localhost')
        const name = url.pathname.replace(/^\/api\//, '').replace(/\/$/, '')
        // Só nomes simples (evita path traversal) e nunca arquivos auxiliares (_lib)
        if (!/^[a-z0-9-]+$/i.test(name)) return next()
        try {
          const mod = await server.ssrLoadModule(`/api/${name}.ts`)
          const handler: ((request: Request) => Promise<Response> | Response) | undefined =
            mod.default?.fetch ?? mod[req.method ?? 'GET']
          if (!handler) return next()
          const request = new Request(url, { method: req.method })
          const response = await handler(request)
          res.statusCode = response.status
          response.headers.forEach((value, key) => res.setHeader(key, value))
          res.end(Buffer.from(await response.arrayBuffer()))
        } catch (error) {
          if (error instanceof Error) server.ssrFixStacktrace(error)
          console.error('[api-dev]', error)
          res.statusCode = 500
          res.setHeader('content-type', 'application/json; charset=utf-8')
          res.end(JSON.stringify({ error: { code: 'ERRO_INTERNO', message: 'Erro interno na função local.' } }))
        }
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  // Variáveis SEM prefixo VITE_ ficam só no servidor (nunca vão para o navegador).
  // Copiamos as de .env/.env.local para process.env para a função local enxergá-las.
  const env = loadEnv(mode, process.cwd(), '')
  for (const key of ['PRICE_PROVIDER', 'BRAPI_TOKEN']) {
    if (env[key] && !process.env[key]) process.env[key] = env[key]
  }

  return {
    plugins: [react(), tailwindcss(), vercelApiDev()],
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts', 'api/**/*.test.ts'],
      // Testes estatísticos da fronteira (milhares de sorteios) passam de 5 s em máquinas lentas
      testTimeout: 30_000,
    },
  }
})
