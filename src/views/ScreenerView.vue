<script setup lang="ts">
import SwingScreener from '@/components/SwingScreener.vue'
import { lq45 } from '@/config/stocks'
</script>

<template>
  <h1 class="text-2xl font-bold">Screener Swing</h1>
  <p class="mt-2 max-w-prose text-muted">
    Memeriksa {{ lq45.codes.length }} saham LQ45 dengan aturan Swing, memakai harga penutupan
    terakhir.
  </p>
  <SwingScreener class="mt-6" :codes="lq45.codes" />
</template>
