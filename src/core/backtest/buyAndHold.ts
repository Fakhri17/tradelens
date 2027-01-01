import type { Candle, MarketData } from '../../schemas/market'
import type { Settings } from '../../schemas/settings'
import { getPriceLimits } from '../market/priceRules'
import {
  executeBuy,
  executeSell,
  getAffordableShares,
  settle,
  sumDividends,
  type Position,
} from './execution'

export function simulateBuyAndHold(
  { code, corporateActions }: MarketData,
  candles: Candle[],
  start: number,
  last: number,
  { general, backtest }: Settings,
): Position | null {
  const entryIndex = candles.findIndex(({ volume }, index) => index >= start && volume > 0)
  const first = candles[entryIndex]
  if (!first || entryIndex > last) return null

  const limitsAt = (index: number) =>
    getPriceLimits(candles[index]!, candles[index - 1]?.close ?? candles[index]!.open)
  const entry = executeBuy(first.open, limitsAt(entryIndex), general.slippageTicks)
  const shares = getAffordableShares(
    entry.fill,
    backtest.capitalPerStockMillion * 1_000_000,
    general.buyFeePercent,
  )
  if (shares === 0) return null

  const settlements = candles.slice(entryIndex, last + 1).map(({ date, close }, offset) => {
    const exit = executeSell(close, limitsAt(entryIndex + offset), general.slippageTicks)
    const dividend = sumDividends(corporateActions, first.date, date)
    return { date, ...settle(entry, exit, shares, dividend, general) }
  })
  const { date: exitDate, ...settlement } = settlements.at(-1)!
  return {
    ...settlement,
    code,
    entryDate: first.date,
    exitDate,
    days: settlements.length,
    marks: settlements.map(({ date, netProfit }) => ({ date, profit: netProfit })),
  }
}
