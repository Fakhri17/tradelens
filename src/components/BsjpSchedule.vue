<script setup lang="ts">
import { computed } from 'vue'

import { getBsjpWindow } from '@/core/strategies/strategies'
import type { Settings } from '@/schemas/settings'
import { formatMoment } from '@/utils/format'

const { settings, now } = defineProps<{ settings: Settings; now: number }>()

const times = computed(() => {
  const { start, end } = getBsjpWindow(settings, now)
  return { start: formatMoment(start, now), end: formatMoment(end, start) }
})
</script>

<template>
  <p class="max-w-prose">
    BSJP dibeli sore, jadi sinyalnya baru dihitung menjelang bursa tutup. Cek lagi
    {{ times.start }}, sebelum {{ times.end }}.
  </p>
</template>
