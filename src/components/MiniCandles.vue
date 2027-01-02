<script setup lang="ts">
import { computed } from 'vue'

import type { Candle } from '@/schemas/market'

const { candles } = defineProps<{ candles: Candle[] }>()

const HEIGHT = 40
const STEP = 16

const bars = computed(() => {
  const recent = candles.slice(-3)
  const highest = Math.max(...recent.map(({ high }) => high))
  const range = highest - Math.min(...recent.map(({ low }) => low)) || 1
  const toY = (price: number) => 1 + ((highest - price) / range) * (HEIGHT - 2)
  return recent.map(({ date, open, high, low, close }, index) => ({
    date,
    x: STEP * index + STEP / 2,
    top: toY(high),
    bottom: toY(low),
    bodyTop: toY(Math.max(open, close)),
    bodyHeight: Math.max((Math.abs(close - open) / range) * (HEIGHT - 2), 1.5),
    isUp: close >= open,
  }))
})
</script>

<template>
  <svg :viewBox="`0 0 ${3 * STEP} ${HEIGHT}`" class="h-10 w-12" aria-hidden="true">
    <g
      v-for="bar in bars"
      :key="bar.date"
      :class="bar.isUp ? 'fill-surface stroke-up' : 'fill-down stroke-down'"
      stroke-width="1.5"
    >
      <line :x1="bar.x" :x2="bar.x" :y1="bar.top" :y2="bar.bottom" />
      <rect :x="bar.x - 5" :y="bar.bodyTop" width="10" :height="bar.bodyHeight" />
    </g>
  </svg>
</template>
