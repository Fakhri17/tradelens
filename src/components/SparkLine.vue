<script setup lang="ts">
import { computed } from 'vue'

const { values } = defineProps<{ values: number[] }>()

const WIDTH = 96
const HEIGHT = 32
// Room for the dot at the end of the line.
const MARGIN = 4

const points = computed(() => {
  const lowest = Math.min(...values)
  const range = Math.max(...values) - lowest || 1
  const step = (WIDTH - 2 * MARGIN) / (values.length - 1)
  return values.map((value, index) => ({
    x: MARGIN + index * step,
    y: MARGIN + (1 - (value - lowest) / range) * (HEIGHT - 2 * MARGIN),
  }))
})
const last = computed(() => points.value.at(-1))
</script>

<template>
  <svg v-if="values.length > 1" :viewBox="`0 0 ${WIDTH} ${HEIGHT}`" aria-hidden="true">
    <polyline
      :points="points.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linejoin="round"
      stroke-linecap="round"
    />
    <circle v-if="last" :cx="last.x" :cy="last.y" r="3.5" fill="currentColor" />
  </svg>
</template>
