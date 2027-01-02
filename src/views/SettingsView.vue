<script setup lang="ts">
import { nextTick, ref, useTemplateRef, watch } from 'vue'
import { storeToRefs } from 'pinia'

import DataBackup from '@/components/DataBackup.vue'
import { defaultSettings, settingsSchema, type Settings } from '@/schemas/settings'
import { useSettingsStore } from '@/stores/settings'

const volumeFields = [
  {
    key: 'volumePeriod',
    label: 'Rata-rata volume dihitung dari berapa hari',
    hint: 'Dipakai juga untuk rata-rata transaksi harian.',
  },
  {
    key: 'volumeMultiplier',
    label: 'Seberapa ramai dibanding biasanya, dalam kali',
    hint: '1,5 berarti volumenya harus lebih dari 1,5 kali rata-rata.',
  },
]

const sections = [
  {
    key: 'risk',
    title: 'Modal dan batas rugi',
    summary: 'Angka awal untuk Hitung lot.',
    fields: [
      {
        key: 'capitalMillion',
        label: 'Modal trading, dalam juta rupiah',
        hint: '10 berarti Rp 10 juta.',
      },
      {
        key: 'riskPercent',
        label: 'Rugi maksimal per transaksi, dalam persen modal',
        hint: '1 berarti paling banyak rugi Rp 1 dari tiap Rp 100 modal.',
      },
      {
        key: 'maxAllocationPercent',
        label: 'Batas modal untuk satu saham, dalam persen',
        hint: 'Supaya modalmu tidak menumpuk di satu saham.',
      },
      {
        key: 'gapScenarioPercent',
        label: 'Perkiraan turun terburuk untuk BSJP, dalam persen',
        hint: 'BSJP tidak punya batas rugi, jadi ruginya diperkirakan dari angka ini.',
      },
    ],
  },
  {
    key: 'general',
    title: 'Biaya broker dan saringan saham',
    summary: 'Berlaku untuk semua strategi.',
    fields: [
      {
        key: 'buyFeePercent',
        label: 'Biaya beli, dalam persen',
        hint: 'Lihat tarif di aplikasi brokermu.',
      },
      {
        key: 'sellFeePercent',
        label: 'Biaya jual, dalam persen',
        hint: 'Termasuk pajak penjualan.',
      },
      {
        key: 'slippageTicks',
        label: 'Selisih harga saat order terisi, dalam fraksi',
        hint: 'Harga asli sering sedikit lebih jelek dari yang terlihat (slippage). 1 berarti meleset satu fraksi saat beli dan satu saat jual.',
      },
      {
        key: 'minAverageValueBillion',
        label: 'Transaksi harian minimal, dalam miliar rupiah',
        hint: 'Saham yang lebih sepi dari ini dilewati, karena susah dijual lagi.',
      },
      {
        key: 'maxDelayMinutes',
        label: 'Harga boleh telat berapa menit',
        hint: 'Saat bursa buka, harga yang lebih telat dari ini ditandai tertunda dan tidak dipakai untuk sinyal BSJP.',
      },
      {
        key: 'rejectBearishMarket',
        label: 'Jangan kasih sinyal saat IHSG lagi turun',
        hint: 'Berlaku untuk Sinyal beli, halaman saham, dan Uji strategi. Kalau data IHSG tidak ada, sinyalnya juga ditahan. BSJP melihat IHSG di penutupan hari bursa sebelumnya.',
      },
    ],
  },
  {
    key: 'swing',
    title: 'Aturan Swing',
    summary: 'Ditahan beberapa hari.',
    fields: [
      {
        key: 'emaFast',
        label: 'Rata-rata harga jangka pendek, dalam hari',
        hint: 'Garis EMA cepat di grafik.',
      },
      {
        key: 'emaSlow',
        label: 'Rata-rata harga jangka panjang, dalam hari',
        hint: 'Garis EMA lambat di grafik. Sinyal baru muncul kalau riwayat harganya minimal tiga kali angka ini.',
      },
      {
        key: 'rsiPeriod',
        label: 'Tenaga beli (RSI) dihitung dari berapa hari',
        hint: 'RSI membandingkan kenaikan dan penurunan harga, dari 0 sampai 100.',
      },
      {
        key: 'rsiLevel',
        label: 'Batas tenaga beli (RSI)',
        hint: 'Terpenuhi saat RSI naik melewati angka ini.',
      },
      ...volumeFields,
      {
        key: 'atrPeriod',
        label: 'Gerak harian (ATR) dihitung dari berapa hari',
        hint: 'ATR adalah rata-rata lebar gerak harga dalam sehari.',
      },
      {
        key: 'stopAtrMultiplier',
        label: 'Jarak batas rugi, dalam kali gerak harian',
        hint: 'Makin besar angkanya, makin jauh batas rugi dari harga beli.',
      },
      {
        key: 'riskReward',
        label: 'Jarak target jual, dalam kali jarak batas rugi',
        hint: '1,5 berarti target untungnya 1,5 kali lebih jauh dari batas rugi.',
      },
      {
        key: 'maxHoldingDays',
        label: 'Paling lama ditahan, dalam hari bursa',
        hint: 'Kalau batas rugi dan target belum kena, saham dijual di harga tutup hari ini. Hari beli dihitung hari ke-1.',
      },
    ],
  },
  {
    key: 'bpjs',
    title: 'Aturan BPJS',
    summary: 'Beli pagi, jual sore.',
    fields: [
      {
        key: 'emaPeriod',
        label: 'Rata-rata harga, dalam hari',
        hint: 'Harga tutup harus di atas rata-rata ini (EMA).',
      },
      {
        key: 'minRangePositionPercent',
        label: 'Seberapa dekat ke harga tertinggi, dalam persen',
        hint: '100 berarti tutup di harga tertinggi hari itu, 0 di harga terendah.',
      },
      ...volumeFields,
      {
        key: 'maxGapPercent',
        label: 'Batal beli kalau dibuka naik lebih dari, dalam persen',
        hint: 'Dibanding harga tutup kemarin.',
      },
      {
        key: 'stopPercent',
        label: 'Jarak batas rugi, dalam persen',
        hint: 'Dihitung ke bawah dari harga beli.',
      },
      {
        key: 'targetPercent',
        label: 'Jarak target jual, dalam persen',
        hint: 'Dihitung ke atas dari harga beli. Kalau tidak kena, saham dijual saat penutupan.',
      },
    ],
  },
  {
    key: 'bsjp',
    title: 'Aturan BSJP',
    summary: 'Beli sore, jual besok pagi.',
    fields: [
      {
        key: 'minutesBeforeClose',
        label: 'Sinyal mulai dihitung berapa menit sebelum tutup',
        hint: 'Makin dekat ke penutupan, harganya makin mirip harga tutup, tapi waktu belinya makin sempit.',
      },
      {
        key: 'emaPeriod',
        label: 'Rata-rata harga, dalam hari',
        hint: 'Harga harus di atas rata-rata ini (EMA).',
      },
      {
        key: 'minRangePositionPercent',
        label: 'Seberapa dekat ke harga tertinggi, dalam persen',
        hint: '100 berarti di harga tertinggi hari itu, 0 di harga terendah.',
      },
      ...volumeFields,
      {
        key: 'rejectUpperLimit',
        label: 'Lewati saham yang sudah mentok di batas atas (ARA)',
        hint: 'Di harga itu biasanya susah kebagian.',
      },
    ],
  },
  {
    key: 'backtest',
    title: 'Uji strategi',
    summary: 'Modal dan batas peringatannya.',
    fields: [
      {
        key: 'capitalPerStockMillion',
        label: 'Modal per saham, dalam juta rupiah',
        hint: 'Dipakai untuk tiap transaksi, lalu dibulatkan ke bawah jadi lot.',
      },
      {
        key: 'maxDrawdownPercent',
        label: 'Ingatkan kalau modal turun lebih dari, dalam persen',
        hint: 'Dihitung dari titik tertinggi modal (drawdown).',
      },
    ],
  },
  {
    key: 'ranking',
    title: 'Urutan saham di Sinyal beli',
    summary: 'Bobot untuk menghitung skor.',
    fields: [
      {
        key: 'trend',
        label: 'Tren',
        hint: 'Seberapa jauh harga di atas rata-ratanya.',
      },
      {
        key: 'momentum',
        label: 'Tenaga beli',
        hint: 'Seberapa besar RSI naik dalam sehari.',
      },
      {
        key: 'volume',
        label: 'Ramainya hari itu',
        hint: 'Volume dibanding rata-ratanya.',
      },
      {
        key: 'liquidity',
        label: 'Gampang dijual lagi',
        hint: 'Seberapa besar transaksi hariannya.',
      },
      {
        key: 'market',
        label: 'Kondisi IHSG',
        hint: 'Nilainya sama untuk semua saham di hari yang sama.',
      },
      {
        key: 'signal',
        label: 'Syarat yang terpenuhi',
        hint: 'Makin banyak syarat strategi yang terpenuhi, makin besar nilainya.',
      },
    ],
  },
]

const store = useSettingsStore()
const { settings } = storeToRefs(store)
const form = useTemplateRef('form')

const draft = ref<Record<string, Record<string, number | boolean | ''>>>({})
const errors = ref<Record<string, string>>({})
const message = ref('')

watch(settings, (value) => (draft.value = structuredClone(value)), { immediate: true })

async function save(next: Settings, success: string) {
  errors.value = {}
  try {
    await store.save(next)
    message.value = success
  } catch {
    message.value =
      'Pengaturannya sudah dipakai, tapi tidak bisa disimpan di browser ini. Nilainya kembali ke awal setelah halaman ditutup.'
  }
}

async function submit() {
  message.value = ''
  const result = settingsSchema.safeParse(draft.value)
  if (result.success) return save(result.data, 'Pengaturan tersimpan.')

  errors.value = Object.fromEntries(
    result.error.issues.map((issue) => [issue.path.join('.'), issue.message]),
  )
  message.value = 'Belum tersimpan. Perbaiki dulu isian yang ditandai.'
  await nextTick()
  const invalid = form.value?.querySelectorAll<HTMLInputElement>('[aria-invalid="true"]') ?? []
  for (const input of invalid) input.closest('details')!.open = true
  invalid[0]?.focus()
}

function reset() {
  if (!window.confirm('Kembalikan semua pengaturan ke nilai awal?')) return
  return save(structuredClone(defaultSettings), 'Semua pengaturan kembali ke nilai awal.')
}
</script>

<template>
  <h1 class="text-2xl font-extrabold tracking-tight sm:text-3xl">Pengaturan</h1>
  <p class="mt-2 max-w-prose text-muted">
    Cukup isi modal dan biaya brokermu. Sisanya boleh dibiarkan, nilai awalnya sudah bisa dipakai.
    Semua tersimpan di browser ini saja.
  </p>

  <form ref="form" class="mt-6 max-w-2xl" novalidate @submit.prevent="submit">
    <details
      v-for="section in sections"
      :key="section.key"
      :open="section.key === 'risk'"
      class="border-b border-line first:border-t"
    >
      <summary class="py-4 hover:text-accent">
        <span class="text-lg font-bold">{{ section.title }}</span>
        <span class="block pl-4 text-sm text-muted">{{ section.summary }}</span>
      </summary>
      <fieldset class="pb-4">
        <legend class="sr-only">{{ section.title }}</legend>
        <div
          v-for="field in section.fields"
          :key="field.key"
          class="grid items-center gap-x-6 gap-y-2 py-3 sm:grid-cols-[1fr_8rem]"
        >
          <div>
            <label :for="`${section.key}.${field.key}`" class="cursor-pointer font-semibold">{{
              field.label
            }}</label>
            <p :id="`${section.key}.${field.key}.hint`" class="text-sm text-muted">
              {{ field.hint }}
            </p>
            <p
              v-if="errors[`${section.key}.${field.key}`]"
              :id="`${section.key}.${field.key}.error`"
              class="text-sm font-semibold text-down"
            >
              {{ errors[`${section.key}.${field.key}`] }}
            </p>
          </div>
          <input
            v-if="typeof draft[section.key]![field.key] === 'boolean'"
            :id="`${section.key}.${field.key}`"
            v-model="draft[section.key]![field.key]"
            type="checkbox"
            :aria-describedby="`${section.key}.${field.key}.hint`"
            class="size-11 accent-accent sm:justify-self-end"
          />
          <input
            v-else
            :id="`${section.key}.${field.key}`"
            v-model.number="draft[section.key]![field.key]"
            type="number"
            step="any"
            inputmode="decimal"
            :aria-invalid="Boolean(errors[`${section.key}.${field.key}`])"
            :aria-describedby="`${section.key}.${field.key}.hint ${section.key}.${field.key}.error`"
            class="field max-w-32 text-right aria-invalid:border-down"
          />
        </div>
      </fieldset>
    </details>

    <div class="mt-6 flex flex-wrap items-center gap-3">
      <button type="submit" class="btn-primary">Simpan pengaturan</button>
      <button type="button" class="btn-outline" @click="reset">Kembalikan ke nilai awal</button>
      <p role="status" class="basis-full">{{ message }}</p>
    </div>
  </form>

  <DataBackup class="mt-10" />
</template>
