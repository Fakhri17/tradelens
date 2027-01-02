<script setup lang="ts">
import { RouterLink } from 'vue-router'
</script>

<template>
  <h1 class="text-2xl font-extrabold tracking-tight">Halamannya tidak ada</h1>
  <p class="mt-2 max-w-prose">
    Mungkin alamatnya salah ketik. Kode saham selalu 4 huruf, contohnya BBCA.
  </p>
  <RouterLink :to="{ name: 'dashboard' }" class="mt-5 btn-primary">Buka daftar saham</RouterLink>
</template>
