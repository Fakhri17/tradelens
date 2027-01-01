import { Decimal } from 'decimal.js'

import { SHARES_PER_LOT } from '../../config/exchange'
import type { LotInput } from '../../schemas/lot'
import { roundToTick, shiftByTicks } from '../market/priceRules'

export type LotLimit = 'risk' | 'cash' | 'allocation'

export interface LotPlan {
  lots: number
  shares: number
  limitedBy: LotLimit
  usedCapital: number
  lossPrice: number
  loss: number
  profit: number | null
  riskReward: number | null
  breakEven: number
}

export function calculateLots(input: LotInput): LotPlan {
  const { entry, target, slippageTicks } = input
  const capital = new Decimal(input.capitalMillion).times(1_000_000)
  const cash = new Decimal(input.cashMillion).times(1_000_000)
  const keptAfterSale = new Decimal(100).minus(input.sellFeePercent).div(100)
  const cost = shiftByTicks(entry, slippageTicks, 'up')
    .times(new Decimal(input.buyFeePercent).plus(100))
    .div(100)
  const getProceeds = (price: Decimal.Value) =>
    Decimal.max(shiftByTicks(price, slippageTicks, 'down'), 0).times(keptAfterSale)

  const gapPrice = new Decimal(entry).times(new Decimal(100).minus(input.gapScenarioPercent))
  const lossPrice = new Decimal(input.stop ?? roundToTick(gapPrice.div(100), 'down'))
  const lossPerShare = cost.minus(getProceeds(lossPrice))
  const profitPerShare = target === null ? null : getProceeds(target).minus(cost)

  const affordable: Record<LotLimit, Decimal> = {
    risk: capital.times(input.riskPercent).div(100).div(lossPerShare),
    cash: cash.div(cost),
    allocation: capital.times(input.maxAllocationPercent).div(100).div(cost),
  }
  const limits = Object.keys(affordable) as LotLimit[]
  const limitedBy = limits.reduce((a, b) => (affordable[b].lt(affordable[a]) ? b : a))
  const lots = affordable[limitedBy].div(SHARES_PER_LOT).floor().toNumber()
  const shares = lots * SHARES_PER_LOT

  return {
    lots,
    shares,
    limitedBy,
    usedCapital: cost.times(shares).toNumber(),
    lossPrice: lossPrice.toNumber(),
    loss: lossPerShare.times(shares).toNumber(),
    profit: profitPerShare?.times(shares).toNumber() ?? null,
    riskReward: profitPerShare?.div(lossPerShare).toNumber() ?? null,
    breakEven: shiftByTicks(cost.div(keptAfterSale), slippageTicks, 'up').toNumber(),
  }
}
