<script setup lang="ts">
import { RouterLink } from 'vue-router'

import StockList from '@/components/StockList.vue'
import { useStockCodes } from '@/composables/useStockCodes'

const { favorites } = useStockCodes()
</script>

<template>
  <h1 class="text-2xl font-extrabold tracking-tight sm:text-3xl">Favorit</h1>
  <p class="mt-2 mb-5 max-w-prose text-muted">
    Saham yang kamu simpan. Daftarnya cuma ada di browser ini.
  </p>
  <StockList v-if="favorites?.length" :scanned-codes="favorites" page="favorites" />
  <div v-else-if="favorites" class="panel max-w-prose">
    <p>
      Belum ada saham favorit. Tekan tanda pembatas buku di samping nama saham untuk menyimpannya.
    </p>
    <RouterLink :to="{ name: 'dashboard' }" class="mt-4 btn-primary">Pilih dari daftar</RouterLink>
  </div>
  <p v-else role="status" class="text-muted">Membuka favorit.</p>
</template>
