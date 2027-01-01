import { describe, expect, it } from 'vitest'

import { getDataStatus, isCacheFresh } from '@/core/market/dataStatus'
import type { MarketData } from '@/schemas/market'

const at = (time: string) => Date.parse(`${time}:00+07:00`)

function snapshot(
  lastCandleDate: string,
  marketTime: string,
  overrides: Partial<MarketData> = {},
): MarketData {
  return {
    code: 'TEST',
    name: 'PT Contoh Tbk',
    source: 'Test',
    marketTime: new Date(at(marketTime)).toISOString(),
    fetchedAt: new Date(at(marketTime)).toISOString(),
    isLastCandleProvisional: false,
    skippedCandles: 0,
    candles: [{ date: lastCandleDate, open: 1, high: 1, low: 1, close: 1, adjClose: 1, volume: 1 }],
    corporateActions: [],
    ...overrides,
  }
}

const closedWednesday = snapshot('2026-12-30', '2026-12-30T16:14')
const provisional = { isLastCandleProvisional: true }

describe('getDataStatus', () => {
  it.each([
    ['during the New Year holiday', '2027-01-01T14:00', 'closing'],
    ['before the next session opens', '2027-01-04T08:59', 'closing'],
    ['while the source catches up after opening', '2027-01-04T09:10', 'closing'],
    ['long after opening without new trades', '2027-01-04T09:20', 'delayed'],
    ['once the next trading day has settled', '2027-01-04T16:45', 'stale'],
  ])('rates the last close %s', (_, now, expected) => {
    expect(getDataStatus(closedWednesday, at(now), 15)).toBe(expected)
  })

  it.each([
    ['2027-01-04T10:00', '2027-01-04T10:10', 'provisional'],
    ['2027-01-04T10:00', '2027-01-04T10:16', 'delayed'],
    ['2027-01-04T11:59', '2027-01-04T13:25', 'provisional'],
    ['2027-01-04T11:59', '2027-01-04T13:40', 'provisional'],
    ['2027-01-04T11:59', '2027-01-04T13:46', 'delayed'],
    ['2027-01-08T11:29', '2027-01-08T13:55', 'provisional'],
    ['2027-01-04T16:01', '2027-01-04T16:30', 'provisional'],
  ])('with trades until %s, at %s is %s', (marketTime, now, expected) => {
    const data = snapshot(marketTime.slice(0, 10), marketTime, provisional)
    expect(getDataStatus(data, at(now), 15)).toBe(expected)
  })

  it('treats a mid-session snapshot as stale once that session has settled', () => {
    const data = snapshot('2027-01-04', '2027-01-04T11:00', provisional)
    expect(getDataStatus(data, at('2027-01-04T16:45'), 15)).toBe('stale')
    expect(getDataStatus(data, at('2027-01-05T10:00'), 15)).toBe('stale')
  })
})

it('applies the configured delay limit', () => {
  const data = snapshot('2027-01-04', '2027-01-04T10:00', provisional)
  expect(getDataStatus(data, at('2027-01-04T10:06'), 5)).toBe('delayed')
})

describe('isCacheFresh', () => {
  it.each([
    ['days later during a holiday', closedWednesday, '2027-01-03T20:00', true],
    ['in the next session', closedWednesday, '2027-01-04T09:00', false],
    [
      'within 5 minutes',
      snapshot('2027-01-04', '2027-01-04T10:00', provisional),
      '2027-01-04T10:04',
      true,
    ],
    [
      'after 5 minutes',
      snapshot('2027-01-04', '2027-01-04T10:00', provisional),
      '2027-01-04T10:05',
      false,
    ],
    [
      'after a mid-session snapshot',
      snapshot('2027-01-04', '2027-01-04T11:00', provisional),
      '2027-01-05T20:00',
      false,
    ],
  ])('%s', (_, data, now, expected) => {
    expect(isCacheFresh(data, at(now))).toBe(expected)
  })
})
