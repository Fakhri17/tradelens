import 'fake-indexeddb/auto'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { database } from '@/lib/indexeddb/database'
import { defaultSettings, settingsSchema } from '@/schemas/settings'
import { useSettingsStore } from '@/stores/settings'

const custom = settingsSchema.parse({ swing: { rsiLevel: 50 } })

beforeEach(async () => {
  setActivePinia(createPinia())
  await database.settings.clear()
})

afterEach(() => vi.restoreAllMocks())

it('starts with the documented defaults', () => {
  expect(defaultSettings).toEqual({
    general: {
      minAverageValueBillion: 10,
      maxDelayMinutes: 15,
      buyFeePercent: 0.15,
      sellFeePercent: 0.25,
      slippageTicks: 1,
      rejectBearishMarket: false,
    },
    risk: {
      capitalMillion: 10,
      riskPercent: 1,
      maxAllocationPercent: 25,
      gapScenarioPercent: 6,
    },
    swing: {
      emaFast: 20,
      emaSlow: 50,
      rsiPeriod: 14,
      rsiLevel: 45,
      atrPeriod: 14,
      volumePeriod: 20,
      volumeMultiplier: 1,
      stopAtrMultiplier: 1.5,
      riskReward: 1.5,
      maxHoldingDays: 10,
    },
    bpjs: {
      emaPeriod: 20,
      volumePeriod: 20,
      volumeMultiplier: 1.5,
      minRangePositionPercent: 75,
      maxGapPercent: 2,
      stopPercent: 2,
      targetPercent: 3,
    },
    bsjp: {
      minutesBeforeClose: 30,
      emaPeriod: 20,
      volumePeriod: 20,
      volumeMultiplier: 1.5,
      minRangePositionPercent: 75,
      rejectUpperLimit: true,
    },
    backtest: { capitalPerStockMillion: 10, maxDrawdownPercent: 20 },
    ranking: { trend: 25, momentum: 20, volume: 20, liquidity: 10, market: 10, signal: 15 },
  })
})

it.each([
  ['an empty field', { rsiPeriod: '' }, 'swing.rsiPeriod'],
  ['a fraction for a period', { emaSlow: 50.5 }, 'swing.emaSlow'],
  ['a period longer than the available history allows', { emaSlow: 151 }, 'swing.emaSlow'],
  ['a fast EMA that is not faster', { emaFast: 50 }, 'swing.emaFast'],
])('rejects %s', (_, swing, path) => {
  const result = settingsSchema.safeParse({ swing })
  expect(result.error?.issues.map((issue) => issue.path.join('.'))).toEqual([path])
})

it('rejects score weights that are all zero', () => {
  const zero = { trend: 0, momentum: 0, volume: 0, liquidity: 0, market: 0, signal: 0 }
  expect(settingsSchema.safeParse({ ranking: zero }).success).toBe(false)
  expect(settingsSchema.safeParse({ ranking: { ...zero, volume: 1 } }).success).toBe(true)
})

it('restores saved settings in a new session', async () => {
  await useSettingsStore().save(custom)
  setActivePinia(createPinia())
  const store = useSettingsStore()
  await store.load()
  expect(store.settings).toEqual(custom)
})

it('fills settings that did not exist when they were saved', async () => {
  await database.table('settings').put({ id: 'current', swing: { rsiLevel: 50 } })
  const store = useSettingsStore()
  await store.load()
  expect(store.settings).toEqual(custom)
})

it('falls back to defaults when the saved settings are damaged or unreadable', async () => {
  await database.table('settings').put({ id: 'current', swing: { rsiLevel: 'rusak' } })
  const store = useSettingsStore()
  await store.load()
  expect(store.settings).toEqual(defaultSettings)

  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(database.settings, 'get').mockRejectedValue(new Error('blocked'))
  await store.load()
  expect(store.settings).toEqual(defaultSettings)
})

it('applies settings even when they cannot be stored, and reports it', async () => {
  vi.spyOn(database.settings, 'put').mockRejectedValue(new Error('full'))
  const store = useSettingsStore()
  await expect(store.save(custom)).rejects.toThrow('full')
  expect(store.settings).toEqual(custom)
})
