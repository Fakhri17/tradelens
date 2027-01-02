<script setup lang="ts">
import { computed } from 'vue'

import { SHARES_PER_LOT } from '@/config/exchange'
import { brokerLimits, type BrokerAnalysis } from '@/core/flow/brokers'
import { formatCompact, formatNumber, formatRupiahWords } from '@/utils/format'
import FlowGauge from './FlowGauge.vue'

const { analysis } = defineProps<{ analysis: BrokerAnalysis }>()

const ROWS = 10

const sides = computed(() => [
  { title: 'Beli', color: 'text-up', positions: analysis.buyers },
  { title: 'Jual', color: 'text-down', positions: analysis.sellers },
])
const retailText = computed(() => {
  const { retailNetValue } = analysis
  if (!retailNetValue) return 'Broker ritel tidak condong beli atau jual.'
  const amount = formatRupiahWords(Math.abs(retailNetValue))
  return retailNetValue > 0
    ? `Broker ritel beli bersih ${amount}, yang melepas broker lain.`
    : `Broker ritel jual bersih ${amount}, yang menampung broker lain.`
})
</script>

<template>
  <div>
    <FlowGauge
      :strength="analysis.strength"
      :strong-at="brokerLimits.strong"
      :level="analysis.level"
    />
    <div class="mt-4 grid grid-cols-2 gap-x-4">
      <table v-for="{ title, color, positions } in sides" :key="title" class="text-right text-xs">
        <caption class="pb-1 text-left text-sm font-semibold">
          {{
            title
          }}
          <span class="font-normal text-muted">{{ positions.length }} broker</span>
        </caption>
        <thead class="text-muted">
          <tr class="border-b border-line">
            <th scope="col" class="py-1 text-left font-normal">Kode</th>
            <th scope="col" class="py-1 font-normal">Bersih</th>
            <th scope="col" class="py-1 font-normal max-sm:hidden">Lot</th>
            <th scope="col" class="py-1 font-normal">Rata2</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="position in positions.slice(0, ROWS)" :key="position.code">
            <th scope="row" class="py-1 text-left font-semibold">
              <span
                :class="{ 'underline decoration-dotted underline-offset-4': position.isRetail }"
              >
                {{ position.code }}</span
              >
            </th>
            <td class="py-1" :class="color">{{ formatCompact(Math.abs(position.netValue)) }}</td>
            <td class="py-1 max-sm:hidden">
              {{ formatCompact(Math.abs(position.netVolume) / SHARES_PER_LOT) }}
            </td>
            <td class="py-1">{{ formatNumber(Math.round(position.averagePrice)) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="mt-3 text-sm">
      Tiga pembeli terbesar rata-rata beli di
      {{ formatNumber(Math.round(analysis.leaderAverage)) }}.
      {{ retailText }}
    </p>
    <p class="mt-1 text-sm text-muted">
      Kode bergaris bawah adalah broker yang nasabahnya kebanyakan ritel, belum diverifikasi. Broker
      cuma perantara, jadi ini bukan bukti siapa pembeli aslinya.
    </p>
  </div>
</template>
