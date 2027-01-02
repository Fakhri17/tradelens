import type { BrokerSummary } from '../../schemas/broker'
import type { MarketData } from '../../schemas/market'
import type { Settings } from '../../schemas/settings'
import type { StrategyName } from '../../schemas/strategy'
import { previousTradingDay } from '../market/calendar'
import type { MarketCondition, MarketConditions } from '../market/condition'
import { getClosedCandles, isStale } from '../market/dataStatus'
import { calculateLots, type LotPlan } from '../risk/lots'
import { screenStock, type ScreenerRow } from '../screener/screener'
import { summarizeStock, type StockSummary, type Trend } from '../screener/stockList'
import { getTradingPlan, type TradingPlan } from '../strategies/strategies'
import { analyzeBrokers, type BrokerAnalysis } from './brokers'
import { summarizeFlow, type FlowLevel, type FlowSummary } from './moneyFlow'

export type CheckName = 'trend' | 'flow' | 'brokers' | 'cost' | 'market' | 'liquidity' | 'signal'
export type Tone = 'good' | 'caution' | 'bad'
export type Stance = 'ready' | 'wait' | 'avoid'

export interface Check {
  name: CheckName
  tone: Tone
}

export interface StockInsight {
  code: string
  row: ScreenerRow
  summary: StockSummary
  flow: FlowSummary | null
  brokers: BrokerAnalysis | null
  // The price compared with what the buyers paid: the leading brokers, or everyone without that data.
  costGap: number | null
  marketCondition: MarketCondition
  checks: Check[]
  stance: Stance
  plan: TradingPlan | null
  lots: LotPlan | null
}

export const costLimits = { caution: 0.1, bad: 0.25 }

const trendTones: Record<Trend, Tone> = { up: 'good', flat: 'caution', down: 'bad' }
const levelTones: Record<FlowLevel, Tone> = {
  strongIn: 'good',
  in: 'good',
  neutral: 'caution',
  out: 'bad',
  strongOut: 'bad',
}
const marketTones: Record<MarketCondition, Tone> = {
  bullish: 'good',
  sideways: 'caution',
  bearish: 'bad',
  unknown: 'caution',
}

function getCostTone(gap: number): Tone {
  if (gap > costLimits.bad) return 'bad'
  return gap > costLimits.caution ? 'caution' : 'good'
}

export function getStance(checks: Check[]): Stance {
  const toneOf = (name: CheckName) => checks.find((check) => check.name === name)?.tone
  const badCount = checks.filter(({ tone }) => tone === 'bad').length
  if (toneOf('liquidity') === 'bad' || badCount > 1) return 'avoid'
  return toneOf('signal') === 'good' && !badCount ? 'ready' : 'wait'
}

function planLots(plan: TradingPlan, { general, risk }: Settings): LotPlan {
  const { buyFeePercent, sellFeePercent, slippageTicks } = general
  return calculateLots({
    ...risk,
    cashMillion: risk.capitalMillion,
    buyFeePercent,
    sellFeePercent,
    slippageTicks,
    entry: plan.entry,
    stop: plan.stop,
    target: plan.target,
  })
}

// Averages of brokers are raw prices, so they only compare with prices that no split has changed.
function getUsableBrokers(data: MarketData, summary: BrokerSummary | null) {
  const lastDate = getClosedCandles(data).at(-1)?.date
  if (!summary || !lastDate || summary.to < previousTradingDay(lastDate)) return null
  const wasSplit = data.corporateActions.some(
    ({ type, date }) => type === 'split' && date >= summary.from,
  )
  return wasSplit ? null : analyzeBrokers(summary)
}

export function analyzeStock(
  strategy: StrategyName,
  data: MarketData,
  brokerSummary: BrokerSummary | null,
  settings: Settings,
  conditions: MarketConditions,
  now: number,
): StockInsight | null {
  if (isStale(data, now)) return null

  const row = screenStock(strategy, data.code, data, settings, conditions, now)
  const summary = summarizeStock(data, settings.swing, now)
  const closed = getClosedCandles(data)
  const flow = summarizeFlow(closed)
  const brokers = getUsableBrokers(data, brokerSummary)
  const average = brokers?.leaderAverage ?? flow?.averagePrice
  const costGap = average ? summary.price / average - 1 : null
  const marketCondition = conditions.get(closed.at(-1)?.date ?? '')?.condition ?? 'unknown'

  const signalTones: Partial<Record<ScreenerRow['status'], Tone>> = {
    met: 'good',
    watch: 'caution',
    unmet: 'caution',
  }
  const tones: [CheckName, Tone | null | undefined][] = [
    ['signal', signalTones[row.status]],
    ['trend', summary.trend && trendTones[summary.trend]],
    ['flow', flow && levelTones[flow.level]],
    ['brokers', brokers && levelTones[brokers.level]],
    ['cost', costGap === null ? null : getCostTone(costGap)],
    ['market', marketTones[marketCondition]],
    ['liquidity', row.signal && (row.signal.criteria.liquidity ? 'good' : 'bad')],
  ]
  const checks = tones.flatMap(([name, tone]) => (tone ? [{ name, tone }] : []))
  const plan = row.signal && getTradingPlan(row.signal, settings, now)
  return {
    code: data.code,
    row,
    summary,
    flow,
    brokers,
    costGap,
    marketCondition,
    checks,
    stance: getStance(checks),
    plan,
    lots: plan && planLots(plan, settings),
  }
}
