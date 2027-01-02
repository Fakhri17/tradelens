<script setup lang="ts">
import { computed } from 'vue'

import { nextTradingDay } from '@/core/market/calendar'
import { getTradingPlan, type EvaluatedSignal } from '@/core/strategies/strategies'
import type { Settings } from '@/schemas/settings'
import { formatDate, formatDateTime, formatRupiah, formatSignedPercent } from '@/utils/format'

const { signal, settings, now } = defineProps<{
  signal: EvaluatedSignal
  settings: Settings
  now: number
}>()

const plan = computed(() => getTradingPlan(signal, settings, now))
const values = computed(() => {
  const { entryDate, entry, stop, target, targetFromDay } = plan.value
  if (stop === null || target === null) {
    return [
      { label: 'Beli sekitar', value: formatRupiah(entry), detail: 'harga sementara' },
      {
        label: 'Jual',
        value: formatDate(nextTradingDay(entryDate)),
        detail: 'begitu bursa buka',
      },
    ]
  }
  const targetStart = targetFromDay > 1 ? `, mulai hari ke-${targetFromDay}` : ''
  const change = (price: number) => formatSignedPercent(price / entry - 1)
  return [
    { label: 'Beli sekitar', value: formatRupiah(entry), detail: 'harga terakhir' },
    { label: 'Batas rugi', value: formatRupiah(stop), detail: `${change(stop)}, jual di sini` },
    { label: 'Target jual', value: formatRupiah(target), detail: change(target) + targetStart },
  ]
})
</script>

<template>
  <div class="rounded-lg bg-soft p-4">
    <dl class="grid grid-cols-3 gap-x-4 sm:max-w-xl">
      <div v-for="item in values" :key="item.label">
        <dt class="text-sm text-muted">{{ item.label }}</dt>
        <dd>
          <span class="text-lg font-bold sm:text-xl">{{ item.value }}</span>
          <span class="block text-sm text-muted">{{ item.detail }}</span>
        </dd>
      </div>
    </dl>
    <template v-if="plan.stop === null || plan.target === null">
      <p class="mt-3 max-w-prose">
        <strong>Ini data sementara</strong>, dari {{ formatDateTime(signal.marketTime) }}. Harga dan
        sinyalnya masih bisa berubah sampai bursa tutup, jadi cek lagi harga di aplikasi brokermu
        sebelum beli.
      </p>
      <p class="mt-2 max-w-prose">
        Cara ini tidak punya batas rugi, karena saham tidak bisa dijual selama bursa tutup. Kalau
        besok dibuka turun, ruginya langsung sebesar itu. Yang paling parah buat saham ini dalam
        sekitar 2 tahun terakhir: dibuka {{ formatSignedPercent(signal.worstOpeningGap) }} dari
        penutupan sebelumnya.
      </p>
    </template>
    <p v-else class="mt-3 max-w-prose">
      Beli waktu bursa buka {{ formatDate(plan.entryDate)
      }}<template v-if="plan.highestEntry !== null"
        >, tapi batalkan kalau dibuka di atas {{ formatRupiah(plan.highestEntry) }}</template
      >. Kalau dapatnya di harga lain, geser juga angkanya: batas rugi
      {{ formatRupiah(plan.entry - plan.stop) }} di bawah harga belimu, target
      {{ formatRupiah(plan.target - plan.entry) }} di atasnya.
      <template v-if="plan.maxHoldingDays === 1">
        Kalau dua-duanya tidak kena, jual hari itu juga waktu penutupan.
      </template>
      <template v-else>
        Kalau dua-duanya tidak kena, jual paling lambat waktu penutupan hari bursa ke-{{
          plan.maxHoldingDays
        }}. Hari beli dihitung hari pertama.
      </template>
    </p>
    <p v-if="plan.isEntryPassed" class="mt-2 max-w-prose font-semibold">
      Jam buka {{ formatDate(plan.entryDate) }} sudah lewat. Beli sekarang berarti tidak lagi
      mengikuti aturan yang diuji di Uji strategi.
    </p>
  </div>
</template>
