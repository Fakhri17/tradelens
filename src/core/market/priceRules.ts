import { Decimal } from 'decimal.js'

import { autoRejectionRules, tickSizes } from '../../config/exchange'
import type { Candle } from '../../schemas/market'

type Direction = 'up' | 'down'

export interface PriceLimits {
  upper: Decimal
  lower: Decimal
}

function getTickSize(price: Decimal): number {
  return tickSizes.bands.find(({ belowPrice }) => price.lt(belowPrice))!.tick
}

export function roundToTick(price: Decimal.Value, direction: Direction): Decimal {
  const exact = new Decimal(price)
  const rounding = direction === 'up' ? Decimal.ROUND_CEIL : Decimal.ROUND_FLOOR
  return exact.toNearest(getTickSize(exact), rounding)
}

export function shiftByTicks(price: Decimal.Value, ticks: number, direction: Direction): Decimal {
  let shifted = roundToTick(price, direction)
  for (let count = 0; count < ticks; count++) {
    shifted =
      direction === 'up'
        ? shifted.plus(getTickSize(shifted))
        : shifted.minus(getTickSize(shifted.minus(1)))
  }
  return shifted
}

// Prices that really traded widen the limits, because some boards follow other rules.
export function getPriceLimits({ date, high, low }: Candle, previousClose: number): PriceLimits {
  const rule = autoRejectionRules.filter(({ effectiveFrom }) => date >= effectiveFrom!).at(-1)
  const band = rule?.bands.find(({ upToPrice }) => previousClose <= upToPrice)
  if (!rule || !band) return { upper: new Decimal(Infinity), lower: new Decimal(0) }

  const reference = new Decimal(previousClose)
  const distance = (limit: typeof band.upper) =>
    'rupiah' in limit ? new Decimal(limit.rupiah) : reference.times(limit.percent).div(100)
  const upper = roundToTick(reference.plus(distance(band.upper)), 'down')
  const lower = roundToTick(
    Decimal.max(reference.minus(distance(band.lower)), rule.minimumPrice),
    'up',
  )
  return { upper: Decimal.max(upper, high), lower: Decimal.min(lower, low) }
}
