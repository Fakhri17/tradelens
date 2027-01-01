import { CLOSE_GRACE_MINUTES, holidayCalendars, tradingHours } from '../../config/exchange'

const DAY_MS = 86_400_000
const WIB_OFFSET_MS = 7 * 3_600_000

// shortcut: years without a calendar only exclude weekends, add the next year's list once BEI
// publishes it (usually September)
const holidays = new Set(holidayCalendars.flatMap(({ dates }) => dates))

const toIsoDate = (time: number) => new Date(time).toISOString().slice(0, 10)

export const toJakartaDate = (time: number) => toIsoDate(time + WIB_OFFSET_MS)

const weekdayOf = (date: string) => new Date(date).getUTCDay()

export function isTradingDay(date: string): boolean {
  const weekday = weekdayOf(date)
  return weekday !== 0 && weekday !== 6 && !holidays.has(date)
}

function findTradingDay(date: string, step: number): string {
  let time = Date.parse(date)
  do time += step
  while (!isTradingDay(toIsoDate(time)))
  return toIsoDate(time)
}

export const previousTradingDay = (date: string) => findTradingDay(date, -DAY_MS)

export const nextTradingDay = (date: string) => findTradingDay(date, DAY_MS)

export function countTradingDays(after: string, until: string): number {
  let count = 0
  for (let date = until; date > after; date = previousTradingDay(date)) count++
  return count
}

export function getTradingTimes(date: string) {
  if (!isTradingDay(date)) return null
  const schedule = weekdayOf(date) === 5 ? tradingHours.friday : tradingHours.regular
  const at = (time: string) => Date.parse(`${date}T${time}:00+07:00`)
  return {
    morning: { start: at(schedule.session1.start), end: at(schedule.session1.end) },
    afternoon: { start: at(schedule.session2.start), end: at(schedule.preClosing.end) },
    settledAt: at(schedule.postTrading.end) + CLOSE_GRACE_MINUTES * 60_000,
  }
}

export function getMarketSession(now: number): {
  status: 'open' | 'break' | 'closed'
  changesAt: number
} {
  const today = toJakartaDate(now)
  const times = getTradingTimes(today)
  if (!times || now >= times.afternoon.end) {
    return { status: 'closed', changesAt: getTradingTimes(nextTradingDay(today))!.morning.start }
  }
  const { morning, afternoon } = times
  if (now < morning.start) return { status: 'closed', changesAt: morning.start }
  if (now < morning.end) return { status: 'open', changesAt: morning.end }
  if (now < afternoon.start) return { status: 'break', changesAt: afternoon.start }
  return { status: 'open', changesAt: afternoon.end }
}
