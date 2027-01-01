<script setup lang="ts">
import { strategyLabels } from '@/config/strategies'
import type { StrategyName } from '@/schemas/strategy'

const strategy = defineModel<StrategyName>({ required: true })
</script>

<template>
  <fieldset class="flex flex-wrap gap-x-6">
    <legend class="text-sm text-muted">Strategi</legend>
    <label
      v-for="({ name, hint }, key) in strategyLabels"
      :key="key"
      class="flex min-h-11 items-center gap-2"
    >
      <input
        v-model="strategy"
        type="radio"
        name="strategy"
        :value="key"
        class="size-5 accent-accent"
      />
      {{ name }}, {{ hint }}
    </label>
  </fieldset>
</template>
