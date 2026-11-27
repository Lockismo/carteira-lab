// PROVISÓRIO — Vercel Function de preços históricos (implementação definitiva na etapa 2).
export default {
  fetch(request: Request): Response {
    const ticker = new URL(request.url).searchParams.get('ticker')
    return Response.json({ ok: true, ticker })
  },
}
