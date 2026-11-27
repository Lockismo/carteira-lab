/**
 * API pública da camada de dados (navegador).
 * import { fetchPriceSeries, fetchCdiDaily, searchTickers } from '../lib/data'
 */
export { fetchBenchmark, fetchPriceSeries, PRICE_FRESH_MS } from './prices'
export { fetchCdiDaily, fetchIpcaMonthly, SGS_CDI, SGS_IPCA } from './bcb'
export { isValidTickerFormat, normalizeTicker, searchLocal, searchTickers, toAssetKind } from './tickers'
export { clearCache } from './cache'
export { DataError, isDataError, toUserMessage, type DataErrorCode } from './errors'
