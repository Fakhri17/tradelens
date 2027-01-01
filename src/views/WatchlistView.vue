<script setup lang="ts">
import { shallowRef, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink } from 'vue-router'

import StockScreener from '@/components/StockScreener.vue'
import { useWatchlistStore } from '@/stores/watchlist'

const { codes } = storeToRefs(useWatchlistStore())

// Removed stocks stay visible until the page is left, so a mistake can be undone.
const shownCodes = shallowRef<string[] | null>(null)
watch(codes, (value) => (shownCodes.value ??= value), { immediate: true })
</script>

<template>
  <h1 class="text-2xl font-bold">Watchlist</h1>
  <p class="mt-2 max-w-prose text-muted">
    Saham yang Anda simpan sendiri, diperiksa dengan aturan yang sama seperti Screener. Daftarnya
    disimpan di browser ini saja.
  </p>
  <StockScreener v-if="shownCodes?.length" class="mt-6" :codes="shownCodes" page="watchlist" />
  <p v-else-if="shownCodes" class="mt-6 max-w-prose">
    Watchlist masih kosong. Tambahkan saham dari
    <RouterLink
      :to="{ name: 'screener' }"
      class="font-semibold text-accent underline hover:text-accent-strong active:no-underline"
      >Screener</RouterLink
    >
    atau dari halaman saham.
  </p>
  <p v-else role="status" class="mt-6 text-muted">Membuka watchlist.</p>
</template>
