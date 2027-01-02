import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { z } from 'zod'

import { usePreference } from '@/composables/usePreference'

const saved = new Map<string, string>()
const storage = {
  getItem: (key: string) => saved.get(key) ?? null,
  setItem: (key: string, value: string) => void saved.set(key, value),
}

beforeEach(() => {
  saved.clear()
  vi.stubGlobal('localStorage', storage)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('usePreference', () => {
  const schema = z.object({ sort: z.enum(['score', 'code']) })
  const use = () => usePreference('test', schema, { sort: 'score' })

  it('remembers a change, also of a single field', async () => {
    use().value.sort = 'code'
    await nextTick()
    expect(use().value).toEqual({ sort: 'code' })
  })

  it.each(['not json', '{"sort":"removed option"}', 'null'])(
    'ignores the saved value %s',
    (text) => {
      saved.set('test', text)
      expect(use().value).toEqual({ sort: 'score' })
    },
  )

  it('keeps working when the browser blocks storage', async () => {
    const block = () => {
      throw new Error('blocked')
    }
    vi.stubGlobal('localStorage', { getItem: block, setItem: block })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const preference = use()
    preference.value = { sort: 'code' }
    await nextTick()
    expect(preference.value).toEqual({ sort: 'code' })
    expect(warn).toHaveBeenCalledOnce()
  })
})

describe('theme', () => {
  async function start(isSystemDark: boolean) {
    const root = { dataset: {} as Record<string, string> }
    let notify: (event: { matches: boolean }) => void = () => {}
    vi.stubGlobal('document', { documentElement: root })
    vi.stubGlobal('window', {
      matchMedia: () => ({
        matches: isSystemDark,
        addEventListener: (_: string, listener: typeof notify) => (notify = listener),
      }),
    })
    vi.resetModules()
    const { themeChoice } = await import('@/composables/useTheme')
    return { root, themeChoice, setSystemDark: (matches: boolean) => notify({ matches }) }
  }

  it('starts dark, also on a light device', async () => {
    expect((await start(false)).root.dataset.theme).toBe('dark')
  })

  it('follows the device when asked to, until another theme is chosen', async () => {
    saved.set('tradelens.theme', '"system"')
    const { root, themeChoice, setSystemDark } = await start(true)
    expect(root.dataset.theme).toBe('dark')
    setSystemDark(false)
    expect(root.dataset.theme).toBe('light')
    themeChoice.value = 'dark'
    expect(root.dataset.theme).toBe('dark')
    await nextTick()
    expect(saved.get('tradelens.theme')).toBe('"dark"')
  })

  it('keeps the chosen theme on a device with the other one', async () => {
    saved.set('tradelens.theme', '"light"')
    const { root } = await start(true)
    expect(root.dataset.theme).toBe('light')
  })
})
