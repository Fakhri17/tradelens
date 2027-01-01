import { ref, watch, type Ref } from 'vue'
import type { z } from 'zod'

function read<T>(key: string, schema: z.ZodType<T>, initial: T): T {
  try {
    const saved = schema.safeParse(JSON.parse(localStorage.getItem(key) ?? 'null'))
    return saved.success ? saved.data : initial
  } catch {
    return initial
  }
}

export function usePreference<T>(key: string, schema: z.ZodType<T>, initial: T) {
  const preference = ref(read(key, schema, initial)) as Ref<T>
  watch(
    preference,
    (value) => {
      try {
        localStorage.setItem(key, JSON.stringify(value))
      } catch (error) {
        console.warn('Preference could not be saved', error)
      }
    },
    { deep: true },
  )
  return preference
}
