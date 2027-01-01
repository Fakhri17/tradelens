const LOCALE = 'id-ID'
const TIME_ZONE = 'Asia/Jakarta'

const number = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 })
const compact = new Intl.NumberFormat(LOCALE, { notation: 'compact', maximumFractionDigits: 1 })
const rupiah = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})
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
const date = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeZone: TIME_ZONE })
const dateTime = new Intl.DateTimeFormat(LOCALE, {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: TIME_ZONE,
})

export const formatNumber = (value: number) => number.format(value)
export const formatCompact = (value: number) => compact.format(value)
export const formatRupiah = (value: number) => rupiah.format(value)
export const formatSignedNumber = (value: number) => signedNumber.format(value)
export const formatSignedPercent = (ratio: number) => signedPercent.format(ratio)
export const formatDate = (isoDate: string) => date.format(new Date(isoDate))
export const formatDateTime = (isoDateTime: string) =>
  `${dateTime.format(new Date(isoDateTime))} WIB`
