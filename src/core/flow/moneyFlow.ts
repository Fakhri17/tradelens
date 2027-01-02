import type { Candle } from '../../schemas/market'
import { sma } from '../indicators/indicators'

export const FLOW_DAYS = 20
export const OUTCOME_DAYS = 10

// Strength runs from -1 (all volume closed at the low) to 1 (all volume closed at the high).
// On two years of LQ45 prices about one in ten 20-day windows reached 0.2.
export const flowLimits = { clear: 0.05, strong: 0.2, flatPriceChange: 0.03 }

// Short periods swing wider than long ones, prices do the opposite.
function getLimits(days: number) {
  const scale = Math.sqrt(days / FLOW_DAYS)
  const { clear, strong, flatPriceChange } = flowLimits
  return { clear: clear / scale, strong: strong / scale, flatPriceChange: flatPriceChange * scale }
}

export type FlowLevel = 'strongIn' | 'in' | 'neutral' | 'out' | 'strongOut'
export type FlowPhase = 'quietBuying' | 'backedRise' | 'unclear' | 'quietSelling' | 'backedFall'

export interface FlowSummary {
  strength: number
  level: FlowLevel
  phase: FlowPhase
  priceChange: number
  averagePrice: number
  closes: number[]
  cumulativeFlow: number[]
}

export interface PastOutcome {
  count: number
  risenCount: number
  median: number
  usualRisenShare: number
  usualMedian: number
}

// The previous close widens the range, so a day locked at ARA or ARB still counts.
function getPressure({ high, low, close }: Candle, previousClose: number): number {
  const top = Math.max(high, previousClose)
  const bottom = Math.min(low, previousClose)
  return top === bottom ? 0 : (2 * close - top - bottom) / (top - bottom)
}

const getFlows = (candles: Candle[]) =>
  candles.map(
    (candle, index) =>
      candle.volume * getPressure(candle, candles[index - 1]?.close ?? candle.close),
  )

function getStrengths(candles: Candle[], days: number): (number | null)[] {
  const flows = sma(getFlows(candles), days)
  const volumes = sma(
    candles.map(({ volume }) => volume),
    days,
  )
  return flows.map((flow, index) =>
    flow === null || !volumes[index] ? null : flow / volumes[index],
  )
}

export function getLevel(
  strength: number,
  { clear, strong }: { clear: number; strong: number },
): FlowLevel {
  if (Math.abs(strength) < clear) return 'neutral'
  if (strength > 0) return strength >= strong ? 'strongIn' : 'in'
  return strength <= -strong ? 'strongOut' : 'out'
}

function getPhase(strength: number, priceChange: number, days: number): FlowPhase {
  const { clear, flatPriceChange } = getLimits(days)
  if (Math.abs(strength) < clear) return 'unclear'
  if (strength > 0) return priceChange > flatPriceChange ? 'backedRise' : 'quietBuying'
  return priceChange < -flatPriceChange ? 'backedFall' : 'quietSelling'
}

export function getPhases(candles: Candle[], days = FLOW_DAYS): (FlowPhase | null)[] {
  return getStrengths(candles, days).map((strength, index) => {
    const earlier = candles[index - days]
    if (strength === null || !earlier) return null
    return getPhase(strength, candles[index]!.close / earlier.close - 1, days)
  })
}

export function summarizeFlow(candles: Candle[], days = FLOW_DAYS): FlowSummary | null {
  const strength = getStrengths(candles, days).at(-1) ?? null
  const earlier = candles.at(-days - 1)
  if (strength === null || !earlier) return null

  const recent = candles.slice(-days)
  const priceChange = recent.at(-1)!.close / earlier.close - 1
  const volume = recent.reduce((sum, candle) => sum + candle.volume, 0)
  const value = recent.reduce(
    (sum, candle) => sum + (candle.volume * (candle.high + candle.low + candle.close)) / 3,
    0,
  )
  let total = 0
  return {
    strength,
    level: getLevel(strength, getLimits(days)),
    phase: getPhase(strength, priceChange, days),
    priceChange,
    averagePrice: value / volume,
    closes: [earlier, ...recent].map(({ close }) => close),
    cumulativeFlow: [
      0,
      ...getFlows(candles)
        .slice(-days)
        .map((flow) => (total += flow)),
    ],
  }
}

// A phase often drops out for a day or two, so only a return after a longer absence is a new start.
// That also keeps the results of two starts from overlapping.
export const getPhaseStarts = (phases: (FlowPhase | null)[], phase: FlowPhase): number[] =>
  phases.flatMap((current, index) =>
    current === phase && !phases.slice(Math.max(index - OUTCOME_DAYS, 0), index).includes(phase)
      ? [index]
      : [],
  )

function getMedian(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = sorted.length >> 1
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

// Bought at the next open and sold at a later close, before costs.
export function getPastOutcome(candles: Candle[], phase: FlowPhase): PastOutcome | null {
  const getReturn = (index: number) => {
    const [entry, exit] = [candles[index + 1], candles[index + OUTCOME_DAYS]]
    return entry && exit ? [exit.close / entry.open - 1] : []
  }
  const phases = getPhases(candles)
  const returns = getPhaseStarts(phases, phase).flatMap(getReturn)
  if (!returns.length) return null

  const usual = phases.flatMap((current, index) => (current === null ? [] : getReturn(index)))
  const countRisen = (values: number[]) => values.filter((value) => value > 0).length
  return {
    count: returns.length,
    risenCount: countRisen(returns),
    median: getMedian(returns),
    usualRisenShare: countRisen(usual) / usual.length,
    usualMedian: getMedian(usual),
  }
}
