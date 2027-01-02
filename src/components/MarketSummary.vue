<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink } from 'vue-router'

import { conditionPeriods } from '@/core/market/condition'
import { useMarketStore } from '@/stores/market'
import { formatCondition, formatDate, formatNumber, formatSignedPercent } from '@/utils/format'

const { date, isFilterActive } = defineProps<{ date: string; isFilterActive: boolean }>()

const { conditions, indexError } = storeToRefs(useMarketStore())
const current = computed(() => conditions.value.get(date))

const { emaFast, emaSlow, change } = conditionPeriods
</script>

<template>
  <section aria-labelledby="market-title">
    <h2 id="market-title" class="font-bold">
      {{ current ? 'IHSG' : 'Arah IHSG' }} {{ formatCondition(current?.condition ?? 'unknown') }}
    </h2>
    <p v-if="current" class="mt-1">
      Ditutup di {{ formatNumber(current.close) }}, {{ formatSignedPercent(current.change) }} dalam
      {{ change }} hari bursa.
      {{
        isFilterActive
          ? 'Sinyal beli ditahan selama IHSG lagi turun.'
          : 'Sinyal beli tetap muncul walaupun IHSG lagi turun.'
      }}
      Ubah di <RouterLink :to="{ name: 'settings' }" class="link">Pengaturan</RouterLink>.
    </p>
    <p v-else class="mt-1 max-w-prose">
      Data IHSG untuk penutupan {{ formatDate(date) }} belum ada. {{ indexError }}
      <strong v-if="isFilterActive">
        Kamu mengatur sinyal ditahan saat IHSG turun, jadi sementara semua sinyal ditahan.
      </strong>
    </p>
    <details class="mt-1 text-sm text-muted">
      <summary class="py-3 hover:text-ink">Cara menentukan arah IHSG</summary>
      <p class="max-w-prose pb-2">
        Disebut lagi naik kalau tiga hal ini terjadi: harga penutupan di atas rata-rata
        {{ emaSlow }} hari, rata-rata {{ emaFast }} hari juga di atasnya, dan harganya naik dalam
        {{ change }} hari bursa. Disebut lagi turun kalau ketiganya kebalikannya. Selain itu
        mendatar.
        <template v-if="current">
          Sekarang rata-rata {{ emaFast }} hari {{ formatNumber(current.emaFast) }} dan rata-rata
          {{ emaSlow }} hari {{ formatNumber(current.emaSlow) }}.
        </template>
      </p>
    </details>
  </section>
</template>
