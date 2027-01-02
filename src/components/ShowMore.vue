<script setup lang="ts">
const STEP = 50

const { total } = defineProps<{ total: number }>()
const count = defineModel<number>({ required: true })
</script>

<template>
  <button v-if="count < total" type="button" class="min-h-11 link" @click="count += STEP">
    Tampilkan {{ Math.min(STEP, total - count) }} lagi, sisa {{ total - count }}
  </button>
</template>
