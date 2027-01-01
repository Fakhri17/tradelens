<script setup lang="ts">
import { computed } from 'vue'

import { getBsjpWindow } from '@/core/strategies/strategies'
import type { Settings } from '@/schemas/settings'
import { formatDateTime } from '@/utils/format'

const { settings, now } = defineProps<{ settings: Settings; now: number }>()

const times = computed(() => {
  const { start, end } = getBsjpWindow(settings, now)
  return {
    start: formatDateTime(new Date(start).toISOString()),
    end: formatDateTime(new Date(end).toISOString()),
  }
})
</script>

<template>
  <p class="max-w-prose">
    Sinyal BSJP hanya dihitung menjelang bursa tutup, karena memakai harga hari itu yang masih
    berjalan. Berikutnya mulai {{ times.start }}, berakhir {{ times.end }}.
  </p>
</template>
