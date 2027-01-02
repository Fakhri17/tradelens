import { toJakartaDate } from '@/core/market/calendar'
import type { MarketCondition } from '@/core/market/condition'

const LOCALE = 'id-ID'
const TIME_ZONE = 'Asia/Jakarta'

const number = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 })
const ratio = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 3 })
const compact = new Intl.NumberFormat(LOCALE, { notation: 'compact', maximumFractionDigits: 1 })
const rupiah = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})
const signedRupiah = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
  signDisplay: 'exceptZero',
})
const words = new Intl.NumberFormat(LOCALE, {
  notation: 'compact',
  compactDisplay: 'long',
  maximumFractionDigits: 1,
})
const percent = new Intl.NumberFormat(LOCALE, { style: 'percent', maximumFractionDigits: 0 })
const signedNumber = new Intl.NumberFormat(LOCALE, {
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero',
})
const signedPercent = new Intl.NumberFormat(LOCALE, {
  style: 'percent',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero',
})
const month = new Intl.DateTimeFormat(LOCALE, {
  month: 'short',
  year: 'numeric',
  timeZone: TIME_ZONE,
})
const date = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeZone: TIME_ZONE })
const dateTime = new Intl.DateTimeFormat(LOCALE, {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: TIME_ZONE,
})
const clock = new Intl.DateTimeFormat(LOCALE, { timeStyle: 'short', timeZone: TIME_ZONE })
const weekday = new Intl.DateTimeFormat(LOCALE, {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: TIME_ZONE,
})

const conditionLabels: Record<MarketCondition, string> = {
  bullish: 'lagi naik',
  sideways: 'mendatar',
  bearish: 'lagi turun',
  unknown: 'belum diketahui',
}

export const formatCondition = (condition: MarketCondition) => conditionLabels[condition]
export const formatNumber = (value: number) => number.format(value)
export const formatRatio = (value: number) => ratio.format(value)
export const formatCompact = (value: number) => compact.format(value)
export const formatRupiah = (value: number) => rupiah.format(value)
export const formatSignedRupiah = (value: number) => signedRupiah.format(value)
export const formatRupiahWords = (value: number) => `Rp ${words.format(value)}`
export const formatPercent = (ratio: number) => percent.format(ratio)
export const formatSignedNumber = (value: number) => signedNumber.format(value)
export const formatSignedPercent = (ratio: number) => signedPercent.format(ratio)
export const formatMonth = (isoDate: string) => month.format(new Date(isoDate))
export const formatDate = (isoDate: string) => date.format(new Date(isoDate))
export const formatDateTime = (isoDateTime: string) =>
  `${dateTime.format(new Date(isoDateTime))} WIB`

export function formatMoment(time: number, now: number) {
  const hour = `pukul ${clock.format(time)} WIB`
  return toJakartaDate(time) === toJakartaDate(now) ? hour : `${weekday.format(time)} ${hour}`
}

export const formatCompany = (name: string) =>
  name
    .replace(/^(Perusahaan Perseroan \(Persero\) )?PT(\. ?| )/i, '')
    .replace(/( \(Persero\))?,? Tbk\.?$/i, '')
