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
    <h2 id="market-title" class="text-lg font-bold">
      IHSG: {{ formatCondition(current?.condition ?? 'unknown') }}
    </h2>
    <slot></slot>
    <p v-if="current" class="mt-1">
      Tutup di {{ formatNumber(current.close) }} pada {{ formatDate(date) }}. EMA {{ emaFast }} di
      {{ formatNumber(current.emaFast) }}, EMA {{ emaSlow }} di {{ formatNumber(current.emaSlow) }},
      perubahan {{ change }} hari bursa {{ formatSignedPercent(current.change) }}.
    </p>
    <p v-else class="mt-1 max-w-prose">
      Data IHSG untuk penutupan {{ formatDate(date) }} belum ada. {{ indexError }}
      <strong v-if="isFilterActive">Karena filter IHSG aktif, semua sinyal ditolak.</strong>
    </p>
    <p class="mt-1 max-w-prose text-sm text-muted">
      Bullish kalau penutupan dan EMA {{ emaFast }} di atas EMA {{ emaSlow }} dan harga naik dalam
      {{ change }} hari bursa. Bearish kalau ketiganya kebalikannya. Selain itu Sideways.
      {{
        isFilterActive
          ? 'Filter IHSG aktif: sinyal ditolak saat Bearish.'
          : 'Filter IHSG tidak aktif: sinyal tetap muncul saat Bearish.'
      }}
      Ubah di
      <RouterLink
        :to="{ name: 'settings' }"
        class="font-semibold text-accent underline hover:text-accent-strong active:no-underline"
        >Pengaturan</RouterLink
      >.
    </p>
  </section>
</template>
