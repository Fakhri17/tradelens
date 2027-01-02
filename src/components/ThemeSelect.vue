<script setup lang="ts">
import { useId } from 'vue'

import { themeChoice } from '@/composables/useTheme'

const id = useId()
</script>

<template>
  <div>
    <label :for="id" class="block text-sm text-muted">Tampilan</label>
    <select :id="id" v-model="themeChoice" class="mt-1 field">
      <option value="system">Ikuti perangkat</option>
      <option value="light">Terang</option>
      <option value="dark">Gelap</option>
    </select>
  </div>
</template>
