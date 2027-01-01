<script setup lang="ts">
const STEP = 50

const { total } = defineProps<{ total: number }>()
const count = defineModel<number>({ required: true })
</script>

<template>
  <button
    v-if="count < total"
    type="button"
    class="h-11 font-semibold text-accent underline hover:text-accent-strong active:no-underline"
    @click="count += STEP"
  >
    Tampilkan {{ Math.min(STEP, total - count) }} lagi, sisa {{ total - count }}
  </button>
</template>
