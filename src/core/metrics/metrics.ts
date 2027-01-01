import { Decimal } from 'decimal.js'

import type { Metrics } from '../../schemas/backtest'
import type { Position } from '../backtest/execution'

export interface EquityPoint {
  date: string
  profit: number
  netReturn: number
  drawdown: number
  drawdownRatio: number
}

const MIN_TRADES = 30

export type Warning = 'noTrades' | 'fewTrades' | 'unprofitable' | 'deepDrawdown'

const sum = (values: number[]) =>
  values.reduce((total, value) => total.plus(value), new Decimal(0)).toNumber()

const divide = (value: number, by: number) =>
  by === 0 ? null : new Decimal(value).div(by).toNumber()

function longestStreak(profits: number[], isHit: (profit: number) => boolean): number {
  let current = 0
  let longest = 0
  for (const profit of profits) {
    current = isHit(profit) ? current + 1 : 0
    longest = Math.max(longest, current)
  }
  return longest
}

// The smallest starting cash that pays for every trade, including making up for earlier losses.
function getCapital(positions: Position[], capitalPerStock: number): number {
  const openPositions = new Map<string, number>()
  for (const { date } of positions.flatMap(({ marks }) => marks)) {
    openPositions.set(date, (openPositions.get(date) ?? 0) + 1)
  }
  const needed = [...openPositions].map(([date, count]) => {
    const closedBefore = positions.filter(({ exitDate }) => exitDate < date)
    return count * capitalPerStock - sum(closedBefore.map(({ netProfit }) => netProfit))
  })
  return Math.max(0, ...needed)
}

export function buildEquityCurve(
  positions: Position[],
  dates: string[],
  capital: number,
): EquityPoint[] {
  if (capital === 0) return []
  const changes = new Map<string, Decimal>()
  for (const { marks } of positions) {
    marks.forEach(({ date, profit }, index) => {
      const change = new Decimal(profit).minus(marks[index - 1]?.profit ?? 0)
      changes.set(date, change.plus(changes.get(date) ?? 0))
    })
  }

  let equity = new Decimal(capital)
  let peak = equity
  return dates.map((date) => {
    equity = equity.plus(changes.get(date) ?? 0)
    peak = Decimal.max(peak, equity)
    const profit = equity.minus(capital)
    const drawdown = equity.minus(peak)
    return {
      date,
      profit: profit.toNumber(),
      netReturn: profit.div(capital).toNumber(),
      drawdown: drawdown.toNumber(),
      drawdownRatio: drawdown.div(peak).toNumber(),
    }
  })
}

export function summarizeProfits(profits: number[]) {
  const gains = profits.filter((profit) => profit > 0)
  const losses = profits.filter((profit) => profit < 0)
  const netProfit = sum(profits)
  const averageWin = divide(sum(gains), gains.length)
  const averageLoss = divide(sum(losses), losses.length)
  return {
    trades: profits.length,
    wins: gains.length,
    losses: losses.length,
    breakeven: profits.length - gains.length - losses.length,
    winRate: divide(gains.length, profits.length),
    netProfit,
    averageWin,
    averageLoss,
    expectancy: divide(netProfit, profits.length),
    profitFactor: divide(sum(gains), -sum(losses)),
    payoffRatio: averageWin === null ? null : divide(averageWin, -(averageLoss ?? 0)),
  }
}

export function evaluatePositions(
  positions: Position[],
  dates: string[],
  testedDays: number,
  capitalPerStock: number,
): { metrics: Metrics; equity: EquityPoint[] } {
  const profits = [...positions]
    .sort((a, b) => a.exitDate.localeCompare(b.exitDate) || a.code.localeCompare(b.code))
    .map(({ netProfit }) => netProfit)
  const summary = summarizeProfits(profits)
  const capital = getCapital(positions, capitalPerStock)
  const equity = buildEquityCurve(positions, dates, capital)
  const heldDays = sum(positions.map(({ marks }) => marks.length))

  return {
    equity,
    metrics: {
      ...summary,
      grossProfit: sum(positions.map(({ grossProfit }) => grossProfit)),
      costs: sum(positions.map(({ costs }) => costs)),
      capital,
      netReturn: divide(summary.netProfit, capital),
      maxDrawdown: Math.max(0, ...equity.map(({ drawdown }) => -drawdown)),
      maxDrawdownRatio: equity.length
        ? Math.max(0, ...equity.map(({ drawdownRatio }) => -drawdownRatio))
        : null,
      averageDays: divide(sum(positions.map(({ days }) => days)), positions.length),
      longestWinStreak: longestStreak(profits, (profit) => profit > 0),
      longestLossStreak: longestStreak(profits, (profit) => profit < 0),
      exposure: divide(heldDays, testedDays),
    },
  }
}

export function getWarnings(metrics: Metrics, maxDrawdownPercent: number): Warning[] {
  if (metrics.trades === 0) return ['noTrades']
  const warnings: Warning[] = []
  if (metrics.trades < MIN_TRADES) warnings.push('fewTrades')
  // A negative net profit is the same fact as a negative expectancy and a profit factor below 1.
  if (metrics.netProfit < 0) warnings.push('unprofitable')
  if ((metrics.maxDrawdownRatio ?? 0) * 100 > maxDrawdownPercent) warnings.push('deepDrawdown')
  return warnings
}

export function groupByMonth(positions: Pick<Position, 'exitDate' | 'netProfit'>[]) {
  const months = new Map<string, number[]>()
  for (const { exitDate, netProfit } of positions) {
    const month = `${exitDate.slice(0, 7)}-01`
    months.set(month, [...(months.get(month) ?? []), netProfit])
  }
  return [...months]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, profits]) => ({ date, count: profits.length, netProfit: sum(profits) }))
}

const RETURN_LIMITS = [-0.1, -0.08, -0.06, -0.04, -0.02, 0, 0.02, 0.04, 0.06, 0.08, 0.1]

export function groupByReturn(positions: Position[]) {
  const groups = [null, ...RETURN_LIMITS].map((from, index) => {
    const to = RETURN_LIMITS[index] ?? null
    const count = positions.filter(
      ({ netReturn }) => netReturn >= (from ?? -Infinity) && netReturn < (to ?? Infinity),
    ).length
    return { from, to, count }
  })
  const filled = groups.map(({ count }) => count > 0)
  return groups.slice(filled.indexOf(true), filled.lastIndexOf(true) + 1)
}
