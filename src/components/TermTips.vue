<script setup lang="ts">
import { useId } from 'vue'

import { terms, type TermName } from '@/config/terms'

const { names } = defineProps<{ names: TermName[] }>()

const id = useId()
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-5 text-sm">
    <span class="text-muted">Arti istilah:</span>
    <template v-for="name in names" :key="name">
      <button
        type="button"
        :popovertarget="`${id}-${name}`"
        class="min-h-11 min-w-11 font-semibold text-accent underline decoration-dotted underline-offset-4 hover:text-accent-strong active:no-underline"
      >
        {{ terms[name].name }}
      </button>
      <p
        :id="`${id}-${name}`"
        popover
        class="term-tip max-w-72 rounded-lg border border-muted bg-surface p-3 text-base text-ink"
      >
        {{ terms[name].meaning }}
      </p>
    </template>
  </div>
</template>

<style scoped>
/* Browsers without anchor positioning show the meaning in the middle of the screen. */
.term-tip {
  margin: auto;
}

@supports (position-area: top) {
  .term-tip {
    margin: 0.25rem;
    position-area: top;
    position-try-fallbacks: flip-block;
  }
}
</style>
