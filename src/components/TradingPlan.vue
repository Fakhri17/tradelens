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
      { label: 'Beli, perkiraan', value: formatRupiah(entry), detail: 'harga sementara' },
      { label: 'Jual', value: formatDate(nextTradingDay(entryDate)), detail: 'di harga buka' },
    ]
  }
  const targetStart = targetFromDay > 1 ? `, mulai hari ke-${targetFromDay}` : ''
  const change = (price: number) => formatSignedPercent(price / entry - 1)
  return [
    { label: 'Beli, perkiraan', value: formatRupiah(entry), detail: 'harga tutup terakhir' },
    { label: 'Stop', value: formatRupiah(stop), detail: `${change(stop)}, batas rugi` },
    { label: 'Target', value: formatRupiah(target), detail: change(target) + targetStart },
  ]
})
</script>

<template>
  <div>
    <dl class="grid grid-cols-3 gap-x-4 sm:max-w-xl">
      <div v-for="item in values" :key="item.label">
        <dt class="text-sm text-muted">{{ item.label }}</dt>
        <dd>
          <span class="text-xl font-bold">{{ item.value }}</span>
          <span class="block text-sm text-muted">{{ item.detail }}</span>
        </dd>
      </div>
    </dl>
    <template v-if="plan.stop === null || plan.target === null">
      <p class="mt-2 max-w-prose">
        <strong>DATA SEMENTARA</strong> {{ formatDateTime(signal.marketTime) }}. Harga, volume, dan
        sinyalnya masih bisa berubah sampai bursa tutup. Periksa lagi harga di broker sebelum
        membeli.
      </p>
      <p class="mt-2 max-w-prose">
        Tidak ada stop, karena saham tidak bisa dijual selama bursa tutup. Kalau dibuka turun,
        ruginya langsung sebesar itu. Pembukaan terburuk saham ini dalam sekitar 2 tahun terakhir:
        {{ formatSignedPercent(signal.worstOpeningGap) }} dari penutupan sebelumnya.
      </p>
    </template>
    <p v-else class="mt-2 max-w-prose">
      Beli di harga buka {{ formatDate(plan.entryDate)
      }}<template v-if="plan.highestEntry !== null"
        >, batal kalau dibuka di atas {{ formatRupiah(plan.highestEntry) }}</template
      >. Lalu hitung ulang: stop {{ formatRupiah(plan.entry - plan.stop) }} di bawah harga beli
      Anda, target {{ formatRupiah(plan.target - plan.entry) }} di atasnya.
      <template v-if="plan.maxHoldingDays === 1">
        Kalau keduanya tidak kena, jual saat penutupan hari itu juga.
      </template>
      <template v-else>
        Jual paling lambat saat penutupan hari bursa ke-{{ plan.maxHoldingDays }}, dihitung dari
        hari beli.
      </template>
    </p>
    <p v-if="plan.isEntryPassed" class="mt-2 max-w-prose font-semibold">
      Jam buka {{ formatDate(plan.entryDate) }} sudah lewat. Membeli sekarang berarti tidak
      mengikuti aturan yang diuji di backtest.
    </p>
  </div>
</template>
