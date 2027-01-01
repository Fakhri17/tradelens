import { describe, expect, it } from 'vitest'

import { evaluatePositions, getWarnings, groupByMonth, groupByReturn } from '@/core/metrics/metrics'
import { position } from './backtestFixture'

const DATES = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06']
const on = (day: number) => ({ exitDate: DATES[day]! })

const evaluate = (positions: ReturnType<typeof position>[]) =>
  evaluatePositions(positions, DATES, 10, 1000)

describe('metrics', () => {
  const { metrics, equity } = evaluate([
    position(-300, on(3)),
    position(200, on(0)),
    position(-100, on(2)),
    position(0, on(4)),
    position(100, on(1)),
  ])

  it('summarises closed trades after costs', () => {
    expect(metrics).toMatchObject({
      trades: 5,
      wins: 2,
      losses: 2,
      breakeven: 1,
      winRate: 0.4,
      grossProfit: -50,
      costs: 50,
      netProfit: -100,
      capital: 1100,
      averageWin: 150,
      averageLoss: -200,
      expectancy: -20,
      profitFactor: 0.75,
      payoffRatio: 0.75,
      averageDays: 1,
      exposure: 0.5,
    })
  })

  it('needs extra capital after losses, so a loss never exceeds 100%', () => {
    expect(metrics.netReturn).toBeCloseTo(-100 / 1100, 12)
    const ruined = evaluate([0, 1, 2, 3].map((day) => position(-900, on(day))))
    expect(ruined.metrics).toMatchObject({ capital: 3700, netProfit: -3600 })
    expect(ruined.metrics.maxDrawdownRatio).toBeCloseTo(3600 / 3700, 12)
  })

  it('orders trades by exit date for streaks and the equity curve', () => {
    expect(metrics).toMatchObject({ longestWinStreak: 2, longestLossStreak: 2 })
    expect(equity.map(({ profit }) => profit)).toEqual([200, 300, 200, -100, -100])
  })

  it('measures drawdown from the highest point', () => {
    expect(metrics.maxDrawdown).toBe(400)
    expect(metrics.maxDrawdownRatio).toBeCloseTo(400 / 1400, 12)
  })

  it('counts losses while a position is still held, and the capital of simultaneous ones', () => {
    const held = [0, 1, 2].map((day, index) => ({
      date: DATES[day]!,
      profit: [-50, -500, 100][index]!,
    }))
    const result = evaluate([
      position(100, { ...on(2), entryDate: DATES[0], marks: held }),
      position(20, { ...on(2), code: 'LAIN' }),
    ])
    expect(result.metrics).toMatchObject({ capital: 2000, maxDrawdown: 500, netProfit: 120 })
    expect(result.equity.map(({ profit }) => profit)).toEqual([-50, -500, 120, 120, 120])
  })

  it('has no ratios without trades, and no profit factor without losses', () => {
    expect(evaluate([])).toMatchObject({
      equity: [],
      metrics: {
        trades: 0,
        winRate: null,
        netReturn: null,
        expectancy: null,
        profitFactor: null,
        payoffRatio: null,
        maxDrawdown: 0,
        maxDrawdownRatio: null,
        averageDays: null,
        exposure: 0,
      },
    })
    expect(evaluate([position(100)]).metrics).toMatchObject({
      profitFactor: null,
      payoffRatio: null,
      averageLoss: null,
      maxDrawdown: 0,
    })
    expect(evaluate([position(-100)]).metrics).toMatchObject({
      profitFactor: 0,
      payoffRatio: null,
      averageWin: null,
    })
  })
})

describe('warnings', () => {
  const warnings = (profits: number[], limit = 20) =>
    getWarnings(evaluate(profits.map((profit) => position(profit))).metrics, limit)
  const many = (profit: number) => Array.from({ length: 30 }, () => profit)

  it.each([
    ['no trades', [], ['noTrades']],
    ['29 trades', many(1).slice(1), ['fewTrades']],
    ['30 profitable trades', many(1), []],
    ['a loss after costs', many(-1), ['unprofitable']],
    ['a deep drawdown', [-201], ['fewTrades', 'unprofitable', 'deepDrawdown']],
  ])('reports %s', (_, profits, expected) => {
    expect(warnings(profits, profits.length === 30 ? 100 : 20)).toEqual(expected)
  })
})

describe('groups', () => {
  it('adds up results per exit month, in order', () => {
    const positions = [
      position(5, { exitDate: '2026-12-01' }),
      position(-3, { exitDate: '2026-11-30' }),
      position(1, { exitDate: '2026-11-02' }),
    ]
    expect(groupByMonth(positions)).toEqual([
      { date: '2026-11-01', count: 2, netProfit: -2 },
      { date: '2026-12-01', count: 1, netProfit: 5 },
    ])
  })

  it('counts every trade once, from the lowest to the highest filled range', () => {
    const groups = groupByReturn([-500, -60, 0, 19, 20].map((profit) => position(profit)))
    expect(groups[0]).toEqual({ from: null, to: -0.1, count: 1 })
    expect(groups.at(-1)).toEqual({ from: 0.02, to: 0.04, count: 1 })
    expect(groups.map(({ count }) => count)).toEqual([1, 0, 0, 1, 0, 0, 2, 1])
  })
})
