<script setup lang="ts">
import { computed } from 'vue'

import { getDataStatus } from '@/core/market/dataStatus'
import type { MarketData } from '@/schemas/market'
import { formatDate, formatDateTime, formatSignedNumber, formatSignedPercent } from '@/utils/format'

const { data, now, maxDelayMinutes } = defineProps<{
  data: MarketData
  now: number
  maxDelayMinutes: number
}>()

const change = computed(() => {
  const [previous, last] = data.candles.slice(-2)
  if (!previous || !last) return null
  const amount = last.close - previous.close
  return { amount, ratio: amount / previous.close }
})
const changeColor = computed(() => {
  if (!change.value?.amount) return 'text-muted'
  return change.value.amount > 0 ? 'text-up' : 'text-down'
})

const status = computed(() => {
  const lastCandle = data.candles.at(-1)
  if (!lastCandle) return null
  const date = formatDate(lastCandle.date)
  return {
    closing: { label: 'Data penutupan', detail: date },
    provisional: { label: 'Data sementara', detail: `${date}, harga masih bisa berubah` },
    delayed: {
      label: 'Data tertunda',
      detail: `harga terakhir dari ${formatDateTime(data.marketTime)}`,
    },
    stale: {
      label: 'Data basi',
      detail: `terakhir ${date}, belum memuat penutupan hari bursa terbaru`,
    },
  }[getDataStatus(data, now, maxDelayMinutes)]
})
</script>

<template>
  <div>
    <p v-if="change">
      <span class="font-semibold" :class="changeColor">
        {{ formatSignedNumber(change.amount) }} ({{ formatSignedPercent(change.ratio) }})
      </span>
      dari penutupan sebelumnya
    </p>
    <p v-if="status" class="mt-1 text-muted">
      <strong class="text-ink">{{ status.label }}</strong> {{ status.detail }}
    </p>
  </div>
</template>
