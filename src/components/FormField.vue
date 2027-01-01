<script setup lang="ts">
defineOptions({ inheritAttrs: false })

const { id, type = 'number' } = defineProps<{
  id: string
  label: string
  type?: 'number' | 'text' | 'datetime-local'
  hint?: string
  error?: string
}>()

const model = defineModel<number | string>({ required: true })
</script>

<template>
  <div>
    <label :for="id" class="block font-semibold">{{ label }}</label>
    <input
      :id="id"
      v-model="model"
      v-bind="$attrs"
      :type="type"
      :step="type === 'number' ? 'any' : undefined"
      :inputmode="type === 'number' ? 'decimal' : undefined"
      :aria-invalid="Boolean(error)"
      :aria-describedby="`${id}.hint ${id}.error`"
      class="mt-1 h-11 w-full rounded border border-muted bg-surface px-3 aria-invalid:border-down"
    />
    <p v-if="hint" :id="`${id}.hint`" class="mt-1 text-sm text-muted">{{ hint }}</p>
    <p v-if="error" :id="`${id}.error`" class="mt-1 text-sm font-semibold text-down">{{ error }}</p>
  </div>
</template>
