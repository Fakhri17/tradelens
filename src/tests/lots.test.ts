import { describe, expect, it } from 'vitest'

import { calculateLots } from '@/core/risk/lots'
import { lotInputSchema, type LotInput } from '@/schemas/lot'

const input: LotInput = {
  capitalMillion: 10,
  cashMillion: 10,
  riskPercent: 1,
  maxAllocationPercent: 25,
  gapScenarioPercent: 6,
  buyFeePercent: 0.15,
  sellFeePercent: 0.25,
  slippageTicks: 1,
  entry: 1000,
  stop: 950,
  target: 1100,
}

describe('calculateLots', () => {
  it('counts fees and slippage on both sides', () => {
    // Buys at 1005 plus 0.15%, sells at 945 or 1095 minus 0.25%.
    const plan = calculateLots(input)
    expect(plan).toMatchObject({ lots: 15, shares: 1500, limitedBy: 'risk', lossPrice: 950 })
    expect(plan.usedCapital).toBeCloseTo(1006.5075 * 1500, 6)
    expect(plan.loss).toBeCloseTo((1006.5075 - 942.6375) * 1500, 6)
    expect(plan.profit).toBeCloseTo((1092.2625 - 1006.5075) * 1500, 6)
    expect(plan.riskReward).toBeCloseTo(85.755 / 63.87, 9)
    expect(plan.breakEven).toBe(1015)
  })

  it.each<[string, Partial<LotInput>, object]>([
    ['cash', { cashMillion: 0.25 }, { lots: 2, limitedBy: 'cash' }],
    ['allocation', { maxAllocationPercent: 5 }, { lots: 4, limitedBy: 'allocation' }],
    ['risk', { stop: 500 }, { lots: 1, limitedBy: 'risk' }],
    ['risk, with nothing left', { stop: 500, riskPercent: 0.1 }, { lots: 0, loss: 0 }],
    ['cash, with nothing left', { cashMillion: 0 }, { lots: 0, limitedBy: 'cash' }],
  ])('is limited by %s', (_, overrides, expected) => {
    expect(calculateLots({ ...input, ...overrides })).toMatchObject(expected)
  })

  it('uses the gap scenario without a stop, and no profit without a target', () => {
    const plan = calculateLots({ ...input, stop: null, target: null })
    expect(plan).toMatchObject({ lots: 13, lossPrice: 940, profit: null, riskReward: null })
    expect(plan.loss).toBeCloseTo((1006.5075 - 935 * 0.9975) * 1300, 6)
  })

  it('never exceeds a limit, while one lot more would', () => {
    for (const entry of [52, 199, 200, 498, 1995, 2000, 4990, 5000, 9875]) {
      const plan = calculateLots({
        ...input,
        capitalMillion: 50,
        cashMillion: 8,
        entry,
        stop: entry * 0.93,
      })
      const isWithin = (lots: number) => {
        const share = lots / plan.lots
        return (
          plan.loss * share <= 500_000 &&
          plan.usedCapital * share <= 8_000_000 &&
          plan.usedCapital * share <= 12_500_000
        )
      }
      expect(plan.lots).toBeGreaterThan(0)
      expect(isWithin(plan.lots)).toBe(true)
      expect(isWithin(plan.lots + 1)).toBe(false)
    }
  })
})

it.each([
  ['stop at the entry', { stop: 1000 }, 'stop'],
  ['a target at the entry', { target: 1000 }, 'target'],
  ['an empty entry', { entry: '' }, 'entry'],
  ['negative cash', { cashMillion: -1 }, 'cashMillion'],
  ['no risk', { riskPercent: 0 }, 'riskPercent'],
])('rejects %s', (_, overrides, field) => {
  const result = lotInputSchema.safeParse({ ...input, ...overrides })
  expect(result.error?.issues.map(({ path }) => path[0])).toEqual([field])
})
