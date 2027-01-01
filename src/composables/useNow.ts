import { onBeforeUnmount, ref } from 'vue'

export function useNow() {
  const now = ref(Date.now())
  const clock = setInterval(() => (now.value = Date.now()), 60_000)
  onBeforeUnmount(() => clearInterval(clock))
  return now
}
