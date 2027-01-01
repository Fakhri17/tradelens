import { Decimal } from 'decimal.js'

import { SHARES_PER_LOT } from '../../config/exchange'
import type { CorporateAction } from '../../schemas/market'
import type { Settings } from '../../schemas/settings'
import { shiftByTicks, type PriceLimits } from '../market/priceRules'

export interface Execution {
  price: Decimal
  fill: Decimal
}

export interface Settlement {
  grossProfit: number
  costs: number
  netProfit: number
  netReturn: number
}

export interface Period {
  from: string
  to: string
}

export interface Position extends Settlement {
  code: string
  entryDate: string
  exitDate: string
  days: number
  marks: { date: string; profit: number }[]
}

export function executeBuy(price: number, { upper }: PriceLimits, ticks: number): Execution {
  const fill = Decimal.min(shiftByTicks(price, ticks, 'up'), upper)
  return { price: new Decimal(price), fill }
}

export function executeSell(price: number, { lower }: PriceLimits, ticks: number): Execution {
  const fill = Decimal.max(shiftByTicks(price, ticks, 'down'), lower)
  return { price: new Decimal(price), fill }
}

export function getAffordableShares(price: Decimal, budget: number, buyFeePercent: number): number {
  const lotCost = price.times(SHARES_PER_LOT).times(new Decimal(buyFeePercent).div(100).plus(1))
  return new Decimal(budget).div(lotCost).floor().times(SHARES_PER_LOT).toNumber()
}

// A buyer on the ex-date no longer receives the dividend, a seller on that date still does.
export function sumDividends(actions: CorporateAction[], entryDate: string, date: string): number {
  return actions.reduce((total, action) => {
    const isReceived = action.type === 'dividend' && action.date > entryDate && action.date <= date
    return isReceived ? total + action.amount : total
  }, 0)
}

export function settle(
  entry: Execution,
  exit: Execution,
  shares: number,
  dividendPerShare: number,
  { buyFeePercent, sellFeePercent }: Settings['general'],
): Settlement {
  const buyFee = entry.fill.times(shares).times(buyFeePercent).div(100)
  const sellFee = exit.fill.times(shares).times(sellFeePercent).div(100)
  const slippage = entry.fill.minus(entry.price).plus(exit.price).minus(exit.fill).times(shares)
  const grossProfit = exit.price.minus(entry.price).plus(dividendPerShare).times(shares)
  const costs = buyFee.plus(sellFee).plus(slippage)
  const netProfit = grossProfit.minus(costs)
  return {
    grossProfit: grossProfit.toNumber(),
    costs: costs.toNumber(),
    netProfit: netProfit.toNumber(),
    netReturn: netProfit.div(entry.fill.times(shares).plus(buyFee)).toNumber(),
  }
}
