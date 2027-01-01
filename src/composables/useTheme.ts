import { computed, ref, watch } from 'vue'
import { z } from 'zod'

import { usePreference } from './usePreference'

const darkScheme = window.matchMedia('(prefers-color-scheme: dark)')
const isSystemDark = ref(darkScheme.matches)
darkScheme.addEventListener('change', ({ matches }) => (isSystemDark.value = matches))

export const themeChoice = usePreference(
  'tradelens.theme',
  z.enum(['system', 'light', 'dark']),
  'system',
)

export const theme = computed(() => {
  if (themeChoice.value !== 'system') return themeChoice.value
  return isSystemDark.value ? 'dark' : 'light'
})

// Charts read their colors while they are created, so the page must change before they are.
watch(theme, (value) => (document.documentElement.dataset.theme = value), {
  immediate: true,
  flush: 'sync',
})
