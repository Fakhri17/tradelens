<script setup lang="ts">
import { strategyLabels } from '@/config/strategies'
import type { StrategyName } from '@/schemas/strategy'

const strategy = defineModel<StrategyName>({ required: true })
</script>

<template>
  <fieldset>
    <legend class="mb-2 text-sm text-muted">Mau pakai cara yang mana?</legend>
    <div class="grid max-w-2xl grid-cols-3 gap-2 sm:gap-3">
      <label
        v-for="({ name, hint }, key) in strategyLabels"
        :key="key"
        class="rounded-lg border border-muted bg-surface p-3 hover:border-accent has-checked:border-accent has-checked:bg-soft"
      >
        <span class="flex items-center gap-2 font-bold">
          <input
            v-model="strategy"
            type="radio"
            name="strategy"
            :value="key"
            class="size-5 shrink-0 accent-accent"
          />
          {{ name }}
        </span>
        <span class="mt-1 block text-sm text-muted">{{ hint }}</span>
      </label>
    </div>
  </fieldset>
</template>
