import { expect, it } from 'vitest'

import { formatCompany, formatMoment } from '@/utils/format'

it.each([
  ['PT Bank Rakyat Indonesia (Persero) Tbk', 'Bank Rakyat Indonesia'],
  ['Perusahaan Perseroan (Persero) PT Telekomunikasi Indonesia Tbk', 'Telekomunikasi Indonesia'],
  ['PT Merdeka Battery Materials Tbk.', 'Merdeka Battery Materials'],
  ['PT. Garuda Indonesia (Persero) Tbk', 'Garuda Indonesia'],
  ['PT.MD Entertainment TBK', 'MD Entertainment'],
  ['PT. Ratu Prabu Energi, Tbk', 'Ratu Prabu Energi'],
  ['PTBA', 'PTBA'],
  ['BREN', 'BREN'],
])('shortens %s', (name, expected) => {
  expect(formatCompany(name)).toBe(expected)
})

it('names the day only when it is not today', () => {
  const now = Date.parse('2027-01-04T08:00:00+07:00')
  expect(formatMoment(Date.parse('2027-01-04T09:00:00+07:00'), now)).toBe('pukul 09.00 WIB')
  expect(formatMoment(Date.parse('2027-01-05T09:00:00+07:00'), now)).toBe(
    'Selasa, 5 Januari pukul 09.00 WIB',
  )
})
