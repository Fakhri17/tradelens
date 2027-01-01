<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink } from 'vue-router'

import FormField from '@/components/FormField.vue'
import StrategyPicker from '@/components/StrategyPicker.vue'
import { useStrategyQuery } from '@/composables/useStrategyQuery'
import { tickSizes } from '@/config/exchange'
import { calculateLots, type LotLimit } from '@/core/risk/lots'
import { lotInputSchema } from '@/schemas/lot'
import { useSettingsStore } from '@/stores/settings'
import { formatNumber, formatRupiah, formatSignedRupiah } from '@/utils/format'

const { settings } = storeToRefs(useSettingsStore())
const strategy = useStrategyQuery()

const draft = ref<Record<string, number | string>>({ entry: '', stop: '', target: '' })
watch(
  settings,
  ({ risk, general: { buyFeePercent, sellFeePercent, slippageTicks } }) => {
    Object.assign(draft.value, risk, { buyFeePercent, sellFeePercent, slippageTicks })
    draft.value.cashMillion = risk.capitalMillion
  },
  { immediate: true },
)

const isOvernight = computed(() => strategy.value === 'bsjp')
const input = computed(() => {
  const { stop, target } = draft.value
  return lotInputSchema.safeParse({
    ...draft.value,
    stop: isOvernight.value ? null : stop,
    target: isOvernight.value || target === '' ? null : target,
  })
})
const plan = computed(() => (input.value.success ? calculateLots(input.value.data) : null))

// Prices start empty, which is no mistake yet.
const errors = computed<Record<string, string>>(() =>
  Object.fromEntries(
    (input.value.error?.issues ?? [])
      .map(({ path, message }) => [String(path[0]), message] as const)
      .filter(([key]) => draft.value[key] !== '' || !['entry', 'stop'].includes(key)),
  ),
)

const limitTexts: Record<LotLimit, { some: string; none: string }> = {
  risk: {
    some: 'Dibatasi oleh risiko per trade.',
    none: 'Rugi dari 1 lot saja sudah melebihi batas risiko Anda.',
  },
  cash: {
    some: 'Dibatasi oleh cash yang tersedia.',
    none: 'Cash tidak cukup untuk 1 lot.',
  },
  allocation: {
    some: 'Dibatasi oleh alokasi maksimum per saham.',
    none: 'Harga 1 lot saja sudah melebihi alokasi maksimum per saham.',
  },
}

const results = computed(() => {
  if (!plan.value?.lots) return []
  const { usedCapital, lossPrice, loss, profit, riskReward, breakEven } = plan.value
  return [
    { label: 'Modal terpakai', hint: 'Termasuk fee beli.', value: formatRupiah(usedCapital) },
    {
      label: isOvernight.value ? 'Estimasi rugi kalau dibuka turun' : 'Estimasi rugi di stop',
      hint: `Kalau terjual di sekitar ${formatRupiah(lossPrice)}, setelah fee dan slippage.`,
      value: formatSignedRupiah(-loss),
    },
    ...(profit === null || riskReward === null
      ? []
      : [
          {
            label: 'Potensi untung di target',
            hint: 'Setelah fee dan slippage.',
            value: formatSignedRupiah(profit),
          },
          {
            label: 'Risk/reward',
            hint: 'Potensi untung dibagi estimasi rugi.',
            value: formatNumber(riskReward),
          },
        ]),
    {
      label: 'Harga impas',
      hint: 'Harga jual terendah yang menutup fee dan slippage.',
      value: formatRupiah(breakEven),
    },
  ]
})

const assumptions = [
  { key: 'capitalMillion', label: 'Modal, dalam juta rupiah' },
  { key: 'cashMillion', label: 'Cash tersedia, dalam juta rupiah' },
  { key: 'riskPercent', label: 'Risiko per trade, dalam persen modal' },
  { key: 'maxAllocationPercent', label: 'Alokasi maksimum per saham, dalam persen modal' },
  { key: 'buyFeePercent', label: 'Fee beli, dalam persen' },
  { key: 'sellFeePercent', label: 'Fee jual, dalam persen' },
  { key: 'slippageTicks', label: 'Slippage, dalam fraksi harga' },
]
</script>

<template>
  <h1 class="text-2xl font-bold">Kalkulator lot</h1>
  <p class="mt-2 max-w-prose text-muted">
    Menghitung berapa lot yang boleh dibeli supaya rugi di satu trade tidak melebihi batas risiko
    Anda.
  </p>

  <StrategyPicker v-model="strategy" class="mt-6" />

  <div class="mt-6 grid gap-x-12 gap-y-10 md:grid-cols-2">
    <form novalidate @submit.prevent>
      <fieldset>
        <legend class="text-lg font-bold">Rencana trade</legend>
        <div class="mt-3 grid gap-4 sm:grid-cols-2">
          <FormField
            id="lot.entry"
            v-model="draft.entry!"
            label="Harga beli"
            :error="errors.entry"
          />
          <FormField
            v-if="isOvernight"
            id="lot.gapScenarioPercent"
            v-model="draft.gapScenarioPercent!"
            label="Skenario dibuka turun, dalam persen"
            :error="errors.gapScenarioPercent"
          />
          <template v-else>
            <FormField
              id="lot.stop"
              v-model="draft.stop!"
              label="Stop"
              hint="Harga jual kalau rugi."
              :error="errors.stop"
            />
            <FormField
              id="lot.target"
              v-model="draft.target!"
              label="Target"
              hint="Boleh kosong."
              :error="errors.target"
            />
          </template>
        </div>
      </fieldset>

      <fieldset class="mt-8">
        <legend class="text-lg font-bold">Modal dan biaya</legend>
        <p class="mt-1 text-sm text-muted">
          Nilai awalnya dari
          <RouterLink
            :to="{ name: 'settings' }"
            class="font-semibold text-accent underline hover:text-accent-strong active:no-underline"
            >Pengaturan</RouterLink
          >. Perubahan di sini hanya berlaku untuk hitungan ini.
        </p>
        <div class="mt-3 grid items-end gap-4 sm:grid-cols-2">
          <FormField
            v-for="{ key, label } in assumptions"
            :id="`lot.${key}`"
            :key="key"
            v-model="draft[key]!"
            :label="label"
            :error="errors[key]"
          />
        </div>
      </fieldset>
    </form>

    <section aria-labelledby="lot-title">
      <h2 id="lot-title" class="text-lg font-bold">Hasil</h2>
      <div role="status">
        <template v-if="plan">
          <p class="mt-1 text-5xl font-bold tracking-tight">{{ formatNumber(plan.lots) }} lot</p>
          <p v-if="plan.lots" class="mt-2">
            {{ formatNumber(plan.shares) }} lembar. {{ limitTexts[plan.limitedBy].some }}
          </p>
          <p v-else class="mt-2 max-w-prose">{{ limitTexts[plan.limitedBy].none }}</p>
        </template>
        <p v-else class="mt-1 max-w-prose">
          {{
            Object.keys(errors).length
              ? 'Perbaiki isian yang ditandai untuk melihat jumlah lot.'
              : `Isi harga beli${isOvernight ? '' : ' dan stop'} untuk melihat jumlah lot.`
          }}
        </p>
      </div>

      <dl v-if="results.length" class="mt-4 border-t border-line">
        <div
          v-for="row in results"
          :key="row.label"
          class="flex items-baseline justify-between gap-4 border-b border-line py-2"
        >
          <dt>
            {{ row.label }}
            <span class="block text-sm text-muted">{{ row.hint }}</span>
          </dt>
          <dd class="text-right font-semibold whitespace-nowrap">{{ row.value }}</dd>
        </div>
      </dl>

      <p v-if="results.length" class="mt-4 max-w-prose">
        <strong>Rugi sebenarnya bisa lebih besar dari estimasi.</strong>
        <template v-if="isOvernight">
          BSJP tidak punya stop, jadi angkanya hanya skenario. Saham bisa dibuka turun lebih dalam
          dari itu.
        </template>
        <template v-else>
          Harga bisa melompati stop saat bursa buka, atau terkunci di batas bawah (ARB) sehingga
          saham tidak bisa dijual.
        </template>
      </p>
      <p v-if="!tickSizes.verified" class="mt-3 max-w-prose text-sm text-muted">
        Harga dibulatkan ke fraksi bursa, yang BELUM DIVERIFIKASI ke idx.co.id.
      </p>
    </section>
  </div>
</template>
