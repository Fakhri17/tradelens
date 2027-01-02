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
    some: 'Lebih dari ini, ruginya bisa melewati batas yang kamu mau.',
    none: 'Rugi dari 1 lot saja sudah melewati batas yang kamu mau.',
  },
  cash: {
    some: 'Ini sebanyak yang bisa dibeli dengan uangmu sekarang.',
    none: 'Uangnya belum cukup untuk 1 lot.',
  },
  allocation: {
    some: 'Lebih dari ini, terlalu banyak modalmu di satu saham.',
    none: 'Harga 1 lot saja sudah melewati batas modal untuk satu saham.',
  },
}

const results = computed(() => {
  if (!plan.value?.lots) return []
  const { usedCapital, lossPrice, loss, profit, riskReward, breakEven } = plan.value
  return [
    { label: 'Uang yang dipakai', hint: 'Termasuk biaya beli.', value: formatRupiah(usedCapital) },
    {
      label: isOvernight.value ? 'Kira-kira rugi kalau dibuka turun' : 'Kira-kira rugi kalau salah',
      hint: `Kalau terjual di sekitar ${formatRupiah(lossPrice)}, sudah termasuk biaya.`,
      value: formatSignedRupiah(-loss),
    },
    ...(profit === null || riskReward === null
      ? []
      : [
          {
            label: 'Kira-kira untung di target jual',
            hint: 'Sudah dipotong biaya.',
            value: formatSignedRupiah(profit),
          },
          {
            label: 'Untung dibanding rugi',
            hint: 'Di atas 1 berarti untungnya lebih besar dari ruginya (risk/reward).',
            value: `${formatNumber(riskReward)} kali`,
          },
        ]),
    {
      label: 'Harga balik modal',
      hint: 'Harga jual terendah yang sudah menutup semua biaya.',
      value: formatRupiah(breakEven),
    },
  ]
})

const capitalFields = [
  {
    key: 'capitalMillion',
    label: 'Modal trading, dalam juta rupiah',
    hint: '10 berarti Rp 10 juta.',
  },
  {
    key: 'cashMillion',
    label: 'Uang yang siap dipakai, dalam juta rupiah',
    hint: 'Yang belum dibelikan saham.',
  },
  {
    key: 'riskPercent',
    label: 'Rugi maksimal, dalam persen modal',
    hint: '1 berarti paling banyak rugi Rp 1 dari tiap Rp 100 modal.',
  },
]
const costFields = [
  { key: 'maxAllocationPercent', label: 'Batas modal untuk satu saham, dalam persen' },
  { key: 'buyFeePercent', label: 'Biaya beli, dalam persen' },
  { key: 'sellFeePercent', label: 'Biaya jual, dalam persen' },
  { key: 'slippageTicks', label: 'Selisih harga saat order terisi, dalam fraksi' },
]
const hasCostError = computed(() => costFields.some(({ key }) => errors.value[key]))
</script>

<template>
  <h1 class="text-2xl font-extrabold tracking-tight sm:text-3xl">Hitung lot</h1>
  <p class="mt-2 max-w-prose text-muted">
    Cari tahu berapa lot yang pas dibeli, supaya kalau salah pun ruginya masih sesuai batasmu.
  </p>

  <StrategyPicker v-model="strategy" class="mt-5" />

  <div class="mt-6 grid items-start gap-x-6 gap-y-4 md:grid-cols-[3fr_2fr] md:grid-rows-[auto_1fr]">
    <section class="hero md:col-start-2" aria-labelledby="lot-title">
      <h2 id="lot-title" class="font-bold">Beli paling banyak</h2>
      <div role="status">
        <template v-if="plan">
          <p class="mt-1 text-5xl font-extrabold tracking-tight">
            {{ formatNumber(plan.lots) }} lot
          </p>
          <p v-if="plan.lots" class="mt-2">
            {{ formatNumber(plan.shares) }} lembar. {{ limitTexts[plan.limitedBy].some }}
          </p>
          <p v-else class="mt-2">{{ limitTexts[plan.limitedBy].none }}</p>
        </template>
        <p v-else class="mt-2">
          {{
            Object.keys(errors).length
              ? 'Perbaiki dulu isian yang ditandai, nanti jumlah lotnya muncul di sini.'
              : `Isi harga beli${isOvernight ? '' : ' dan batas rugi'} dulu, nanti jumlah lotnya muncul di sini.`
          }}
        </p>
      </div>
    </section>

    <form class="panel md:col-start-1 md:row-span-2 md:row-start-1" novalidate @submit.prevent>
      <fieldset>
        <legend class="text-xl font-bold">Rencana belimu</legend>
        <div class="mt-3 grid gap-4 sm:grid-cols-2">
          <FormField
            id="lot.entry"
            v-model="draft.entry!"
            label="Harga beli"
            hint="Harga per lembar."
            :error="errors.entry"
          />
          <FormField
            v-if="isOvernight"
            id="lot.gapScenarioPercent"
            v-model="draft.gapScenarioPercent!"
            label="Kalau besok dibuka turun, dalam persen"
            hint="Perkiraan terburukmu, karena BSJP tidak punya batas rugi."
            :error="errors.gapScenarioPercent"
          />
          <template v-else>
            <FormField
              id="lot.stop"
              v-model="draft.stop!"
              label="Batas rugi"
              hint="Dijual di harga ini kalau turun (stop loss)."
              :error="errors.stop"
            />
            <FormField
              id="lot.target"
              v-model="draft.target!"
              label="Target jual"
              hint="Boleh kosong."
              :error="errors.target"
            />
          </template>
        </div>
      </fieldset>

      <fieldset class="mt-8">
        <legend class="text-xl font-bold">Modalmu</legend>
        <p class="mt-1 text-sm text-muted">
          Angka awalnya dari
          <RouterLink :to="{ name: 'settings' }" class="link">Pengaturan</RouterLink>. Kalau diubah
          di sini, yang di Pengaturan tetap sama.
        </p>
        <div class="mt-3 grid gap-4 sm:grid-cols-2">
          <FormField
            v-for="{ key, label, hint } in capitalFields"
            :id="`lot.${key}`"
            :key="key"
            v-model="draft[key]!"
            :label="label"
            :hint="hint"
            :error="errors[key]"
          />
        </div>
        <details class="mt-4">
          <summary class="py-2.5 font-semibold text-accent hover:underline">
            Biaya dan batas lainnya
            <span v-if="hasCostError" class="text-down">(ada yang perlu diperbaiki)</span>
          </summary>
          <div class="mt-2 grid items-end gap-4 sm:grid-cols-2">
            <FormField
              v-for="{ key, label } in costFields"
              :id="`lot.${key}`"
              :key="key"
              v-model="draft[key]!"
              :label="label"
              :error="errors[key]"
            />
          </div>
        </details>
      </fieldset>
    </form>

    <div>
      <dl v-if="results.length">
        <div
          v-for="row in results"
          :key="row.label"
          class="flex items-baseline justify-between gap-4 border-b border-line py-3"
        >
          <dt>
            {{ row.label }}
            <span class="block text-sm text-muted">{{ row.hint }}</span>
          </dt>
          <dd class="text-right font-semibold whitespace-nowrap">{{ row.value }}</dd>
        </div>
      </dl>

      <p v-if="results.length" class="mt-4 max-w-prose">
        <strong>Rugi aslinya bisa lebih besar dari perkiraan ini.</strong>
        <template v-if="isOvernight">
          BSJP tidak punya batas rugi, dan besoknya saham bisa dibuka turun lebih dalam lagi.
        </template>
        <template v-else>
          Harga bisa langsung dibuka di bawah batas rugimu, atau mentok di batas bawah (ARB) sampai
          tidak bisa dijual.
        </template>
      </p>
      <p v-if="!tickSizes.verified" class="mt-3 max-w-prose text-sm text-muted">
        Harga dibulatkan ke fraksi bursa, yang belum diverifikasi ke idx.co.id.
      </p>
    </div>
  </div>
</template>
