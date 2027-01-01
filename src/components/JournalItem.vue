<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'

import { strategyLabels } from '@/config/strategies'
import { getCapital, getResult } from '@/core/journal/journal'
import type { JournalEntry } from '@/schemas/journal'
import {
  formatDateTime,
  formatNumber,
  formatRupiah,
  formatSignedPercent,
  formatSignedRupiah,
} from '@/utils/format'

const { entry } = defineProps<{ entry: JournalEntry }>()
const emit = defineEmits<{ edit: []; remove: [] }>()

const result = computed(() => getResult(entry))
const resultColor = computed(() => {
  const profit = result.value?.netProfit ?? 0
  return profit > 0 ? 'text-up' : profit < 0 ? 'text-down' : ''
})

const formatTime = (time: string) => formatDateTime(`${time}+07:00`)
const formatPlan = (price: number | null) => (price === null ? 'Tidak diisi' : formatRupiah(price))

const details = computed(() => [
  { label: 'Modal, termasuk fee beli', value: formatRupiah(getCapital(entry)) },
  { label: 'Fee beli', value: formatRupiah(entry.buyFee) },
  ...(entry.exit && result.value
    ? [
        { label: 'Fee jual', value: formatRupiah(entry.exit.fee) },
        { label: 'Laba kotor', value: formatSignedRupiah(result.value.grossProfit) },
        { label: 'Lama ditahan', value: `${result.value.days} hari bursa` },
      ]
    : []),
  { label: 'Stop rencana', value: formatPlan(entry.stop) },
  { label: 'Target rencana', value: formatPlan(entry.target) },
])

const linkClass =
  'h-11 font-semibold text-accent underline hover:text-accent-strong active:no-underline'
</script>

<template>
  <li class="border-b border-line py-3">
    <div class="grid grid-cols-[1fr_auto] items-start gap-x-4 gap-y-1">
      <div>
        <RouterLink
          :to="{ name: 'stock', params: { kode: entry.code }, query: { strategi: entry.strategy } }"
          class="inline-flex min-h-11 items-center text-lg font-bold text-accent underline hover:text-accent-strong active:no-underline md:min-h-0"
        >
          {{ entry.code }}
        </RouterLink>
        <p class="text-sm text-muted">
          {{ strategyLabels[entry.strategy].name }}, {{ formatNumber(entry.lots) }} lot
        </p>
      </div>
      <p v-if="result" class="text-right">
        <span class="text-lg font-bold" :class="resultColor">
          {{ formatSignedRupiah(result.netProfit) }}
        </span>
        <span class="block text-sm" :class="resultColor">
          {{ formatSignedPercent(result.netReturn) }} bersih
        </span>
      </p>
      <p v-else class="font-semibold">Masih dipegang</p>
    </div>
    <p class="mt-1">
      Beli {{ formatRupiah(entry.entryPrice) }}, {{ formatTime(entry.entryAt) }}.
      <template v-if="entry.exit">
        Jual {{ formatRupiah(entry.exit.price) }}, {{ formatTime(entry.exit.at) }}.
      </template>
    </p>

    <details class="mt-1">
      <summary class="py-2.5 font-semibold text-accent hover:underline active:text-accent-strong">
        Rincian<span class="sr-only"> {{ entry.code }}</span>
      </summary>
      <dl class="max-w-md border-t border-line">
        <div
          v-for="{ label, value } in details"
          :key="label"
          class="flex justify-between gap-4 border-b border-line py-2"
        >
          <dt class="text-muted">{{ label }}</dt>
          <dd class="text-right">{{ value }}</dd>
        </div>
      </dl>
      <p v-if="entry.reason" class="mt-3 max-w-prose break-words">
        <strong>Alasan:</strong> {{ entry.reason }}
      </p>
      <p v-if="entry.notes" class="mt-2 max-w-prose break-words whitespace-pre-line">
        <strong>Catatan:</strong> {{ entry.notes }}
      </p>
      <div class="flex gap-x-6">
        <button type="button" :class="linkClass" @click="emit('edit')">
          Ubah<span class="sr-only"> catatan {{ entry.code }}</span>
        </button>
        <button type="button" :class="linkClass" @click="emit('remove')">
          Hapus<span class="sr-only"> catatan {{ entry.code }}</span>
        </button>
      </div>
    </details>
  </li>
</template>
