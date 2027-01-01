import 'fake-indexeddb/auto'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { lq45 } from '@/config/stocks'
import { database } from '@/lib/indexeddb/database'
import { readBacktestRecords } from '@/repositories/backtestRepository'
import type { MarketData } from '@/schemas/market'
import { LQ45_SCOPE, useBacktestStore } from '@/stores/backtest'
import { shortSettings, stockWithSignal } from './backtestFixture'

const fetchMock = vi.fn<typeof fetch>()
const codeOf = (input: Parameters<typeof fetch>[0]) => String(input).split('=')[1]!
const stock = (code: string): MarketData =>
  stockWithSignal(
    Array.from({ length: 12 }, () => [1050, 1050, 1050, 1050]),
    { code },
  )

beforeEach(async () => {
  setActivePinia(createPinia())
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockImplementation(async (input) => Response.json(stock(codeOf(input))))
  await Promise.all([database.marketData.clear(), database.backtests.clear()])
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  fetchMock.mockReset()
})

describe('loading', () => {
  it('asks for at most five stocks at once and skips the ones that fail', async () => {
    let active = 0
    let peak = 0
    fetchMock.mockImplementation(async (input) => {
      peak = Math.max(peak, ++active)
      await new Promise((resolve) => setTimeout(resolve, 1))
      active--
      if (codeOf(input) === 'BBCA') throw new Error('offline')
      return Response.json(stock(codeOf(input)))
    })
    const store = useBacktestStore()
    await store.start('swing', LQ45_SCOPE, shortSettings)
    expect(peak).toBe(5)
    expect(store.run?.failures).toMatchObject([{ code: 'BBCA' }])
    expect(store.run?.datasets.map(({ code }) => code)).toEqual(
      lq45.codes.filter((code) => code !== 'BBCA'),
    )
    expect(store.progress).toBeNull()
  })

  it('uses fresh cached prices without another request', async () => {
    const store = useBacktestStore()
    await store.start('swing', 'BBCA', shortSettings)
    await store.start('swing', 'BBCA', shortSettings)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('reports why nothing could be tested', async () => {
    fetchMock.mockImplementation(async () =>
      Response.json({ error: { code: 'NOT_FOUND', message: 'Tidak ada.' } }, { status: 404 }),
    )
    const store = useBacktestStore()
    await store.start('swing', 'ZZZZ', shortSettings)
    expect(store).toMatchObject({ run: null, error: 'Tidak ada.', progress: null })
  })

  it('reports a history that is too short to test', async () => {
    fetchMock.mockImplementation(async () => Response.json(stockWithSignal([])))
    const store = useBacktestStore()
    await store.start('swing', 'TEST', shortSettings)
    expect(store.run).toBeNull()
    expect(store.error).toContain('terlalu pendek')
  })

  it('stops asking for more stocks after it is cancelled', async () => {
    const store = useBacktestStore()
    const pending = store.start('swing', LQ45_SCOPE, shortSettings)
    store.cancel()
    await pending
    expect(store).toMatchObject({ run: null, progress: null })
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(5)
  })
})

describe('the IHSG filter', () => {
  const settings = {
    ...shortSettings,
    general: { ...shortSettings.general, rejectBearishMarket: true },
  }

  it('asks for the index only when the filter is on', async () => {
    const store = useBacktestStore()
    await store.start('swing', 'BBCA', shortSettings)
    expect(fetchMock.mock.calls.map(([input]) => String(input))).toEqual(['/api/saham?kode=BBCA'])
    await store.start('swing', 'BBCA', settings)
    expect(fetchMock).toHaveBeenLastCalledWith('/api/saham?kode=COMPOSITE', expect.anything())
    expect(store.run).not.toBeNull()
  })

  it('does not run without the index', async () => {
    fetchMock.mockRejectedValue(new Error('offline'))
    const store = useBacktestStore()
    await store.start('swing', 'BBCA', settings)
    expect(store).toMatchObject({ run: null, progress: null })
    expect(store.error).toContain('IHSG')
  })
})

it('runs and records the chosen strategy, next to a comparison of all', async () => {
  const store = useBacktestStore()
  await store.start('bpjs', 'BBCA', shortSettings)
  expect(store.run?.comparison?.strategies.map(({ strategy }) => strategy)).toEqual([
    'swing',
    'bpjs',
    'bsjp',
  ])
  await store.testOutOfSample()
  expect(await readBacktestRecords()).toMatchObject([{ strategy: 'bpjs', scope: 'BBCA' }])
})

describe('the last 30% of the data', () => {
  it('stays untested until asked for, then is recorded once with its settings', async () => {
    const store = useBacktestStore()
    await store.start('swing', 'BBCA', shortSettings)
    expect(store.run).toMatchObject({ outOfSample: null, inSample: { metrics: { trades: 0 } } })
    expect(await readBacktestRecords()).toEqual([])

    await store.testOutOfSample()
    await store.testOutOfSample()
    const records = await readBacktestRecords()
    expect(records).toHaveLength(1)
    expect(records[0]).toMatchObject({
      scope: 'BBCA',
      settings: shortSettings,
      splitDate: store.run?.periods.outOfSample.from,
      outOfSample: store.run?.outOfSample?.metrics,
    })

    setActivePinia(createPinia())
    const reopened = useBacktestStore()
    await reopened.loadRecords()
    expect(reopened.records).toEqual(records)
  })

  it('shows the result even when it cannot be stored, and ignores damaged records', async () => {
    await database.table('backtests').add({ scope: 'rusak' })
    expect(await readBacktestRecords()).toEqual([])

    vi.spyOn(database.backtests, 'add').mockRejectedValue(new Error('full'))
    const store = useBacktestStore()
    await store.start('swing', 'BBCA', shortSettings)
    await expect(store.testOutOfSample()).rejects.toThrow('full')
    expect(store.run?.outOfSample).not.toBeNull()
    expect(store.records).toHaveLength(1)
  })
})
