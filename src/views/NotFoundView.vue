<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <h1 class="text-2xl font-bold">Halaman tidak ditemukan</h1>
  <p class="mt-2 max-w-prose">
    Kode saham harus 4 huruf. Ketik kodenya di kolom atas, atau
    <RouterLink
      :to="{ name: 'stock', params: { kode: 'BBCA' } }"
      class="font-semibold text-accent underline hover:text-accent-strong active:no-underline"
    >
      buka contoh saham BBCA</RouterLink
    >.
  </p>
</template>
