<script setup lang="ts">
import { computed } from 'vue'

import { levelLabels } from '@/config/flow'
import type { FlowLevel } from '@/core/flow/moneyFlow'

// The strong level sits halfway between the middle and the end of the bar.
const {
  strength,
  strongAt,
  level,
  compact = false,
} = defineProps<{
  strength: number
  strongAt: number
  level: FlowLevel
  compact?: boolean
}>()

const position = computed(() => {
  const share = Math.min(Math.max(strength / (2 * strongAt), -1), 1)
  return `${50 + share * 50}%`
})
const color = computed(() => {
  if (level === 'neutral') return 'text-muted'
  return strength > 0 ? 'text-up' : 'text-down'
})
</script>

<template>
  <div>
    <p class="font-semibold" :class="[color, compact ? 'text-sm' : 'text-lg']">
      {{ levelLabels[level] }}
    </p>
    <div class="relative mt-1.5 h-1.5 rounded-sm gauge-bar" aria-hidden="true">
      <span
        class="absolute -top-1 h-3.5 w-1.5 -translate-x-1/2 rounded-sm bg-ink ring-2 ring-surface"
        :style="{ left: position }"
      ></span>
    </div>
    <div v-if="!compact" class="mt-2 flex justify-between text-sm text-muted" aria-hidden="true">
      <span>Distribusi</span><span>Netral</span><span>Akumulasi</span>
    </div>
  </div>
</template>

<style scoped>
.gauge-bar {
  background: linear-gradient(
    to right,
    var(--color-down),
    var(--color-line) 42%,
    var(--color-line) 58%,
    var(--color-up)
  );
}
</style>
