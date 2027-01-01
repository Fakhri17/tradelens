import { describe, expect, it } from 'vitest'

import { autoRejectionRules, holidayCalendars, tickSizes } from '@/config/exchange'
import { getSector, lq45, sectorList } from '@/config/stocks'
import {
  isTradingDay,
  nextTradingDay,
  previousTradingDay,
  toJakartaDate,
} from '@/core/market/calendar'
import { stockCodeSchema } from '@/schemas/market'

const DAY_MS = 86_400_000

function countTradingDays(year: number) {
  let count = 0
  for (let time = Date.UTC(year, 0, 1); time < Date.UTC(year + 1, 0, 1); time += DAY_MS) {
    if (isTradingDay(new Date(time).toISOString().slice(0, 10))) count++
  }
  return count
}

describe('trading calendar', () => {
  it('has the 241 trading days BEI announced for 2027', () => {
    expect(countTradingDays(2027)).toBe(241)
  })

  it('lists each holiday once, on a weekday inside its period', () => {
    for (const { dates, effectiveFrom, effectiveTo } of holidayCalendars) {
      expect(new Set(dates).size).toBe(dates.length)
      for (const date of dates) {
        expect([0, 6]).not.toContain(new Date(date).getUTCDay())
        expect(date >= effectiveFrom! && date <= effectiveTo!).toBe(true)
      }
    }
  })

  it.each([
    ['2027-01-04', '2026-12-30'],
    ['2027-01-06', '2027-01-04'],
    ['2027-03-16', '2027-03-05'],
    ['2026-12-28', '2026-12-23'],
  ])('finds the trading days next to %s across holidays', (date, expected) => {
    expect(previousTradingDay(date)).toBe(expected)
    expect(nextTradingDay(expected)).toBe(date)
  })

  it('changes date at midnight in Jakarta', () => {
    expect(toJakartaDate(Date.parse('2026-12-30T16:59:59Z'))).toBe('2026-12-30')
    expect(toJakartaDate(Date.parse('2026-12-30T17:00:00Z'))).toBe('2026-12-31')
  })
})

describe('price rules', () => {
  it('covers every price with ascending bands', () => {
    const limits = [
      tickSizes.bands.map(({ belowPrice }) => belowPrice),
      ...autoRejectionRules.map(({ bands }) => bands.map(({ upToPrice }) => upToPrice)),
    ]
    for (const prices of limits) {
      expect(prices).toEqual([...prices].sort((a, b) => a - b))
      expect(prices.at(-1)).toBe(Infinity)
    }
  })

  it('has one auto rejection rule for every date, without gaps', () => {
    autoRejectionRules.slice(1).forEach(({ effectiveFrom }, index) => {
      const previousEnd = Date.parse(autoRejectionRules[index]!.effectiveTo!)
      expect(Date.parse(effectiveFrom!)).toBe(previousEnd + DAY_MS)
    })
  })
})

it('lists 45 different valid LQ45 codes', () => {
  expect(new Set(lq45.codes).size).toBe(45)
  expect(lq45.codes.every((code) => stockCodeSchema.safeParse(code).success)).toBe(true)
})

it('gives every LQ45 stock one sector', () => {
  expect(lq45.codes.filter((code) => !getSector(code))).toEqual([])
  const listed = Object.values(sectorList.sectors).flatMap((codes) => codes.split(' '))
  expect(new Set(listed).size).toBe(listed.length)
})
