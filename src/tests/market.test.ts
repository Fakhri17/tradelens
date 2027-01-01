import 'fake-indexeddb/auto'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { database } from '@/lib/indexeddb/database'
import {
  MAX_CACHED_STOCKS,
  readCachedMarketData,
  refreshMarketData,
} from '@/repositories/marketRepository'
import { getMarketData } from '@/services/api/marketApi'
import { normalizeChart } from '@/services/providers/yahoo'
import { useMarketStore } from '@/stores/market'
import { chartPayload, validRow } from './yahooFixture'

const fetchMock = vi.fn<typeof fetch>()
const marketData = (code: string, now = Date.now()) =>
  normalizeChart(chartPayload([validRow], { symbol: `${code}.JK` }), code, now)
const respondWith = (code: string) => Response.json(marketData(code))

beforeEach(async () => {
  setActivePinia(createPinia())
  vi.stubGlobal('fetch', fetchMock)
  await database.marketData.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  fetchMock.mockReset()
})

describe('market API client', () => {
  it('shares one request between simultaneous callers, then asks again', async () => {
    fetchMock.mockImplementation(async () => respondWith('BBCA'))
    await Promise.all([getMarketData('BBCA'), getMarketData('BBCA')])
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await getMarketData('BBCA')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('rejects a response that does not match the schema', async () => {
    fetchMock.mockResolvedValue(Response.json({ code: 'BBCA', candles: [] }))
    await expect(getMarketData('BBCA')).rejects.toThrow('tidak lengkap')
  })
})

describe('market cache', () => {
  it('returns what was fetched and ignores damaged entries', async () => {
    fetchMock.mockResolvedValue(respondWith('BBCA'))
    const fetched = await refreshMarketData('BBCA')
    expect(await readCachedMarketData('BBCA')).toEqual(fetched)

    await database.marketData.put({ ...fetched, candles: [] })
    expect(await readCachedMarketData('BBCA')).toBeNull()
  })

  it('drops the oldest entries beyond the size limit', async () => {
    const codeOf = (index: number) =>
      `AA${String.fromCharCode(65 + Math.floor(index / 26), 65 + (index % 26))}`
    await database.marketData.bulkPut(
      Array.from({ length: MAX_CACHED_STOCKS }, (_, index) => marketData(codeOf(index), index)),
    )
    fetchMock.mockResolvedValue(respondWith('BBCA'))
    await refreshMarketData('BBCA')
    expect(await database.marketData.count()).toBe(MAX_CACHED_STOCKS)
    expect(await readCachedMarketData(codeOf(0))).toBeNull()
    expect(await readCachedMarketData(codeOf(1))).not.toBeNull()
    expect(await readCachedMarketData('BBCA')).not.toBeNull()
  })

  it('still returns data when browser storage fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(database.marketData, 'get').mockRejectedValue(new Error('blocked'))
    vi.spyOn(database, 'transaction').mockRejectedValue(new Error('full'))
    fetchMock.mockResolvedValue(respondWith('BBCA'))
    expect(await readCachedMarketData('BBCA')).toBeNull()
    expect((await refreshMarketData('BBCA')).code).toBe('BBCA')
  })
})

describe('market store', () => {
  it('uses a fresh cache without a request unless asked to refresh', async () => {
    await database.marketData.put(marketData('BBCA'))
    fetchMock.mockResolvedValue(respondWith('BBCA'))
    const store = useMarketStore()
    await store.load('BBCA')
    expect(store.data?.code).toBe('BBCA')
    expect(fetchMock).not.toHaveBeenCalled()
    await store.load('BBCA', { refresh: true })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('shows an old cache and the reason when the request fails', async () => {
    const error = { code: 'RATE_LIMITED', message: 'Sumber data sibuk.' }
    await database.marketData.put(marketData('BBCA', Date.parse('2026-12-30T11:00:00+07:00')))
    fetchMock.mockResolvedValue(Response.json({ error }, { status: 503 }))
    const store = useMarketStore()
    await store.load('BBCA')
    expect(store.data?.code).toBe('BBCA')
    expect(store.error).toBe('Sumber data sibuk.')
    expect(store.isLoading).toBe(false)
  })

  it('ignores a slow response for a stock the user already left', async () => {
    let finishFirst: (response: Response) => void = () => {}
    fetchMock
      .mockReturnValueOnce(new Promise((resolve) => (finishFirst = resolve)))
      .mockResolvedValueOnce(respondWith('BBRI'))
    const store = useMarketStore()
    const first = store.load('BBCA')
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    await store.load('BBRI')
    finishFirst(respondWith('BBCA'))
    await first
    expect(store.data?.code).toBe('BBRI')
    expect(store.isLoading).toBe(false)
  })
})
