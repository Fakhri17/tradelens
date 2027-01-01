<script setup lang="ts">
import StockScreener from '@/components/StockScreener.vue'
import { lq45 } from '@/config/stocks'
</script>

<template>
  <h1 class="text-2xl font-bold">Screener</h1>
  <p class="mt-2 max-w-prose text-muted">
    Memeriksa {{ lq45.codes.length }} saham LQ45 memakai harga penutupan terakhir.
  </p>
  <StockScreener class="mt-6" :codes="lq45.codes" />
</template>
