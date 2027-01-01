<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useTemplateRef } from 'vue'

import { SHARES_PER_LOT } from '@/config/exchange'
import { strategyLabels } from '@/config/strategies'
import { journalEntrySchema, type JournalEntry } from '@/schemas/journal'
import type { Settings } from '@/schemas/settings'
import { useJournalStore } from '@/stores/journal'
import { formatNumber, formatRupiah } from '@/utils/format'
import FormField from './FormField.vue'

const { entry, settings } = defineProps<{ entry: JournalEntry | null; settings: Settings }>()
const emit = defineEmits<{ saved: [code: string]; cancel: [] }>()

const store = useJournalStore()
const form = useTemplateRef('form')
const heading = useTemplateRef('heading')

const draft = ref({
  code: entry?.code ?? '',
  strategy: entry?.strategy ?? 'swing',
  lots: entry?.lots ?? '',
  entryAt: entry?.entryAt ?? '',
  entryPrice: entry?.entryPrice ?? '',
  buyFee: entry?.buyFee ?? '',
  stop: entry?.stop ?? '',
  target: entry?.target ?? '',
  reason: entry?.reason ?? '',
  notes: entry?.notes ?? '',
})
const isSold = ref(Boolean(entry?.exit))
const sale = ref({
  at: entry?.exit?.at ?? '',
  price: entry?.exit?.price ?? '',
  fee: entry?.exit?.fee ?? '',
})
const errors = ref<Record<string, string>>({})
const saveError = ref('')
const isSaving = ref(false)

function describeFee(price: number | string, percent: number) {
  const value = Number(price) * Number(draft.value.lots) * SHARES_PER_LOT
  const estimate = value > 0 ? `, sekitar ${formatRupiah(Math.round((value * percent) / 100))}` : ''
  return `Lihat bukti transaksi broker. Di Pengaturan ${formatNumber(percent)}%${estimate}.`
}
const buyFeeHint = computed(() =>
  describeFee(draft.value.entryPrice, settings.general.buyFeePercent),
)
const sellFeeHint = computed(() => describeFee(sale.value.price, settings.general.sellFeePercent))

async function submit() {
  const { stop, target } = draft.value
  const result = journalEntrySchema.safeParse({
    ...draft.value,
    id: entry?.id,
    stop: stop === '' ? null : stop,
    target: target === '' ? null : target,
    exit: isSold.value ? sale.value : null,
  })
  errors.value = Object.fromEntries(
    result.error?.issues.map(({ path, message }) => [path.join('.'), message]) ?? [],
  )
  saveError.value = ''
  if (!result.success) {
    await nextTick()
    form.value?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus()
    return
  }

  isSaving.value = true
  try {
    await store.save(result.data)
    emit('saved', result.data.code)
  } catch {
    saveError.value = 'Catatan belum tersimpan, karena browser ini menolak menyimpannya. Coba lagi.'
  } finally {
    isSaving.value = false
  }
}

onMounted(() => heading.value?.focus())
</script>

<template>
  <form
    ref="form"
    class="max-w-3xl border-y border-line py-6"
    novalidate
    aria-labelledby="journal-form-title"
    @submit.prevent="submit"
  >
    <h2 id="journal-form-title" ref="heading" tabindex="-1" class="text-lg font-bold">
      {{ entry ? `Ubah catatan ${entry.code}` : 'Catat trade baru' }}
    </h2>

    <fieldset class="mt-4">
      <legend class="sr-only">Pembelian</legend>
      <div class="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
        <FormField
          id="journal.code"
          v-model="draft.code"
          type="text"
          label="Kode saham, 4 huruf"
          :error="errors.code"
          maxlength="4"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
          class="uppercase"
        />
        <div>
          <label for="journal.strategy" class="block font-semibold">Strategi</label>
          <select
            id="journal.strategy"
            v-model="draft.strategy"
            class="mt-1 h-11 w-full rounded border border-muted bg-surface px-3"
          >
            <option v-for="({ name }, key) in strategyLabels" :key="key" :value="key">
              {{ name }}
            </option>
          </select>
        </div>
        <FormField id="journal.lots" v-model="draft.lots" label="Jumlah lot" :error="errors.lots" />
        <FormField
          id="journal.entryAt"
          v-model="draft.entryAt"
          type="datetime-local"
          label="Waktu beli, WIB"
          :error="errors.entryAt"
        />
        <FormField
          id="journal.entryPrice"
          v-model="draft.entryPrice"
          label="Harga beli per lembar"
          :error="errors.entryPrice"
        />
        <FormField
          id="journal.buyFee"
          v-model="draft.buyFee"
          label="Fee beli, dalam rupiah"
          :hint="buyFeeHint"
          :error="errors.buyFee"
        />
        <FormField
          id="journal.stop"
          v-model="draft.stop"
          label="Stop rencana"
          hint="Boleh kosong."
          :error="errors.stop"
        />
        <FormField
          id="journal.target"
          v-model="draft.target"
          label="Target rencana"
          hint="Boleh kosong."
          :error="errors.target"
        />
      </div>
    </fieldset>

    <fieldset class="mt-6">
      <legend class="font-semibold">Status</legend>
      <div class="flex flex-wrap gap-x-6">
        <label class="flex min-h-11 items-center gap-2">
          <input v-model="isSold" type="radio" :value="false" class="size-5 accent-accent" />
          Masih dipegang
        </label>
        <label class="flex min-h-11 items-center gap-2">
          <input v-model="isSold" type="radio" :value="true" class="size-5 accent-accent" />
          Sudah dijual semua
        </label>
      </div>
      <div v-if="isSold" class="mt-2 grid gap-4 sm:grid-cols-2 md:grid-cols-3">
        <FormField
          id="journal.exit.at"
          v-model="sale.at"
          type="datetime-local"
          label="Waktu jual, WIB"
          :error="errors['exit.at']"
        />
        <FormField
          id="journal.exit.price"
          v-model="sale.price"
          label="Harga jual per lembar"
          :error="errors['exit.price']"
        />
        <FormField
          id="journal.exit.fee"
          v-model="sale.fee"
          label="Fee jual, dalam rupiah"
          :hint="sellFeeHint"
          :error="errors['exit.fee']"
        />
      </div>
    </fieldset>

    <div class="mt-6 grid gap-4">
      <FormField
        id="journal.reason"
        v-model="draft.reason"
        type="text"
        label="Alasan membeli"
        hint="Boleh kosong."
        :error="errors.reason"
        maxlength="500"
      />
      <div>
        <label for="journal.notes" class="block font-semibold">Catatan</label>
        <textarea
          id="journal.notes"
          v-model="draft.notes"
          rows="3"
          maxlength="2000"
          aria-describedby="journal.notes.hint"
          class="mt-1 w-full rounded border border-muted bg-surface px-3 py-2"
        ></textarea>
        <p id="journal.notes.hint" class="text-sm text-muted">
          Boleh kosong. Misalnya pelajaran dari trade ini.
        </p>
      </div>
    </div>

    <div class="mt-6 flex flex-wrap items-center gap-3">
      <button
        type="submit"
        :disabled="isSaving"
        class="h-11 rounded bg-accent px-4 font-semibold text-on-accent hover:bg-accent-strong active:underline disabled:bg-line disabled:text-muted"
      >
        Simpan catatan
      </button>
      <button
        type="button"
        class="h-11 rounded border border-accent px-4 font-semibold text-accent hover:bg-accent hover:text-on-accent active:bg-accent-strong"
        @click="emit('cancel')"
      >
        Batal
      </button>
      <p role="alert" class="basis-full font-semibold text-down">{{ saveError }}</p>
    </div>
  </form>
</template>
