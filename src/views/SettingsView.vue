<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'

import DataBackup from '@/components/DataBackup.vue'
import { defaultSettings, settingsSchema, type Settings } from '@/schemas/settings'
import { useSettingsStore } from '@/stores/settings'

const sections = [
  {
    key: 'general',
    title: 'Umum',
    fields: [
      {
        key: 'minAverageValueBillion',
        label: 'Nilai transaksi harian minimal, dalam miliar rupiah',
        hint: 'Saham yang lebih sepi dari ini dianggap sulit dijual kembali.',
      },
      {
        key: 'maxDelayMinutes',
        label: 'Batas keterlambatan data, dalam menit',
        hint: 'Saat bursa buka, data yang lebih lambat dari ini diberi label tertunda dan tidak dipakai untuk sinyal BSJP.',
      },
      {
        key: 'buyFeePercent',
        label: 'Fee beli, dalam persen',
        hint: 'Biaya broker setiap kali membeli. Lihat tarif broker Anda.',
      },
      {
        key: 'sellFeePercent',
        label: 'Fee jual, dalam persen',
        hint: 'Biaya broker setiap kali menjual, termasuk pajak penjualan.',
      },
      {
        key: 'slippageTicks',
        label: 'Slippage, dalam fraksi harga',
        hint: 'Selisih harga saat order terisi. 1 berarti beli dan jual masing-masing lebih buruk satu fraksi.',
      },
      {
        key: 'rejectBearishMarket',
        label: 'Tolak sinyal saat IHSG Bearish',
        hint: 'Berlaku untuk screener, sinyal saham, dan backtest. Kalau data IHSG tidak ada, sinyal juga ditolak. BSJP memakai IHSG penutupan hari bursa sebelumnya.',
      },
    ],
  },
  {
    key: 'risk',
    title: 'Modal dan risiko',
    fields: [
      {
        key: 'capitalMillion',
        label: 'Modal, dalam juta rupiah',
        hint: 'Seluruh modal trading Anda. Isian ini dan di bawahnya menjadi nilai awal kalkulator lot.',
      },
      {
        key: 'riskPercent',
        label: 'Risiko per trade, dalam persen modal',
        hint: 'Rugi terbesar yang Anda terima di satu trade. Angka 1 berarti Rp 1 dari setiap Rp 100 modal.',
      },
      {
        key: 'maxAllocationPercent',
        label: 'Alokasi maksimum per saham, dalam persen modal',
        hint: 'Membatasi besarnya satu posisi, walaupun batas risikonya masih longgar.',
      },
      {
        key: 'gapScenarioPercent',
        label: 'Skenario dibuka turun untuk BSJP, dalam persen',
        hint: 'BSJP tidak punya stop, jadi kalkulator lot memakai penurunan ini sebagai perkiraan rugi.',
      },
    ],
  },
  {
    key: 'swing',
    title: 'Swing',
    fields: [
      {
        key: 'emaFast',
        label: 'Periode EMA cepat',
        hint: 'Rata-rata harga jangka pendek, dalam hari bursa.',
      },
      {
        key: 'emaSlow',
        label: 'Periode EMA lambat',
        hint: 'Rata-rata harga jangka panjang. Sinyal butuh data minimal tiga kali periode ini.',
      },
      {
        key: 'rsiPeriod',
        label: 'Periode RSI',
        hint: 'RSI mengukur kuat lemahnya kenaikan harga, dari 0 sampai 100.',
      },
      {
        key: 'rsiLevel',
        label: 'Level RSI',
        hint: 'Syarat lolos saat RSI naik melewati angka ini.',
      },
      {
        key: 'volumePeriod',
        label: 'Periode rata-rata volume dan nilai transaksi',
        hint: 'Jumlah hari bursa yang dirata-rata.',
      },
      {
        key: 'volumeMultiplier',
        label: 'Pengali volume',
        hint: 'Volume hari itu harus lebih dari rata-rata dikali angka ini.',
      },
      {
        key: 'atrPeriod',
        label: 'Periode ATR',
        hint: 'ATR adalah rata-rata lebar gerak harga dalam sehari.',
      },
      {
        key: 'stopAtrMultiplier',
        label: 'Jarak stop, dalam kali ATR',
        hint: 'Stop adalah batas rugi. Angka lebih besar berarti batas rugi lebih jauh dari harga beli.',
      },
      {
        key: 'riskReward',
        label: 'Jarak target, dalam kali jarak stop',
        hint: 'Angka 1,5 berarti target untung 1,5 kali lebih jauh daripada batas rugi.',
      },
      {
        key: 'maxHoldingDays',
        label: 'Paling lama ditahan, dalam hari bursa',
        hint: 'Kalau stop dan target tidak kena, saham dijual di harga tutup hari ini. Hari beli dihitung hari ke-1.',
      },
    ],
  },
  {
    key: 'bpjs',
    title: 'BPJS, beli pagi jual sore',
    fields: [
      {
        key: 'emaPeriod',
        label: 'Periode EMA',
        hint: 'Harga tutup harus di atas rata-rata harga selama jumlah hari ini.',
      },
      {
        key: 'minRangePositionPercent',
        label: 'Posisi penutupan minimal, dalam persen',
        hint: '100 berarti tutup di harga tertinggi hari itu, 0 di harga terendah.',
      },
      {
        key: 'volumePeriod',
        label: 'Periode rata-rata volume dan nilai transaksi',
        hint: 'Jumlah hari bursa yang dirata-rata.',
      },
      {
        key: 'volumeMultiplier',
        label: 'Pengali volume',
        hint: 'Volume hari itu harus lebih dari rata-rata dikali angka ini.',
      },
      {
        key: 'maxGapPercent',
        label: 'Gap naik maksimal, dalam persen',
        hint: 'Kalau harga buka naik lebih dari ini dibanding penutupan kemarin, order dibatalkan.',
      },
      {
        key: 'stopPercent',
        label: 'Jarak stop, dalam persen',
        hint: 'Batas rugi di bawah harga beli.',
      },
      {
        key: 'targetPercent',
        label: 'Jarak target, dalam persen',
        hint: 'Target untung di atas harga beli. Kalau tidak kena, saham dijual saat penutupan.',
      },
    ],
  },
  {
    key: 'bsjp',
    title: 'BSJP, beli sore jual pagi',
    fields: [
      {
        key: 'minutesBeforeClose',
        label: 'Mulai dihitung, dalam menit sebelum bursa tutup',
        hint: 'Makin dekat ke penutupan, makin mirip datanya dengan harga tutup, tapi makin sempit waktu untuk membeli.',
      },
      {
        key: 'emaPeriod',
        label: 'Periode EMA',
        hint: 'Harga harus di atas rata-rata harga selama jumlah hari ini.',
      },
      {
        key: 'minRangePositionPercent',
        label: 'Posisi harga minimal, dalam persen',
        hint: '100 berarti di harga tertinggi hari itu, 0 di harga terendah.',
      },
      {
        key: 'volumePeriod',
        label: 'Periode rata-rata volume dan nilai transaksi',
        hint: 'Jumlah hari bursa yang dirata-rata.',
      },
      {
        key: 'volumeMultiplier',
        label: 'Pengali volume',
        hint: 'Volume sementara hari itu harus lebih dari rata-rata dikali angka ini.',
      },
      {
        key: 'rejectUpperLimit',
        label: 'Tolak saham yang sudah menyentuh ARA',
        hint: 'ARA adalah batas kenaikan harga dalam sehari. Di harga itu order beli sulit terisi.',
      },
    ],
  },
  {
    key: 'backtest',
    title: 'Backtest',
    fields: [
      {
        key: 'capitalPerStockMillion',
        label: 'Modal per saham, dalam juta rupiah',
        hint: 'Dipakai untuk setiap trade dan dibulatkan ke bawah menjadi lot.',
      },
      {
        key: 'maxDrawdownPercent',
        label: 'Batas drawdown, dalam persen',
        hint: 'Drawdown adalah penurunan modal dari titik tertingginya. Di atas angka ini muncul peringatan.',
      },
    ],
  },
  {
    key: 'ranking',
    title: 'Bobot skor screener',
    fields: [
      {
        key: 'trend',
        label: 'Tren',
        hint: 'Seberapa jauh harga di atas rata-ratanya.',
      },
      {
        key: 'momentum',
        label: 'Momentum',
        hint: 'Seberapa besar RSI naik dalam sehari.',
      },
      {
        key: 'volume',
        label: 'Volume',
        hint: 'Seberapa ramai dibanding rata-ratanya.',
      },
      {
        key: 'liquidity',
        label: 'Likuiditas',
        hint: 'Seberapa besar nilai transaksi hariannya.',
      },
      {
        key: 'market',
        label: 'Kondisi pasar',
        hint: 'Kondisi IHSG. Nilainya sama untuk semua saham di hari yang sama.',
      },
      {
        key: 'signal',
        label: 'Kualitas sinyal',
        hint: 'Berapa banyak syarat strategi yang lolos.',
      },
    ],
  },
]

const store = useSettingsStore()
const { settings } = storeToRefs(store)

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
      'Pengaturan dipakai sekarang, tapi tidak bisa disimpan di browser ini. Nilainya kembali ke awal setelah halaman ditutup.'
  }
}

async function submit() {
  message.value = ''
  const result = settingsSchema.safeParse(draft.value)
  if (result.success) return save(result.data, 'Pengaturan tersimpan.')

  errors.value = Object.fromEntries(
    result.error.issues.map((issue) => [issue.path.join('.'), issue.message]),
  )
  await nextTick()
  document.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus()
}

function reset() {
  return save(structuredClone(defaultSettings), 'Semua pengaturan kembali ke nilai awal.')
}
</script>

<template>
  <h1 class="text-2xl font-bold">Pengaturan</h1>
  <p class="mt-2 max-w-prose text-muted">
    Dipakai untuk menghitung sinyal, skor, backtest, dan lot, dan disimpan di browser ini saja.
  </p>

  <form class="mt-8 max-w-2xl" novalidate @submit.prevent="submit">
    <fieldset v-for="section in sections" :key="section.key" class="mb-10">
      <legend class="text-lg font-bold">{{ section.title }}</legend>
      <div
        v-for="field in section.fields"
        :key="field.key"
        class="grid items-center gap-x-6 gap-y-2 border-b border-line py-3 sm:grid-cols-[1fr_8rem]"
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
          class="h-11 w-32 rounded border border-muted bg-surface px-3 text-right aria-invalid:border-down"
        />
      </div>
    </fieldset>

    <div class="flex flex-wrap items-center gap-3">
      <button
        type="submit"
        class="h-11 rounded bg-accent px-4 font-semibold text-on-accent hover:bg-accent-strong active:underline"
      >
        Simpan pengaturan
      </button>
      <button
        type="button"
        class="h-11 rounded border border-accent px-4 font-semibold text-accent hover:bg-accent hover:text-on-accent active:bg-accent-strong"
        @click="reset"
      >
        Kembalikan ke nilai awal
      </button>
      <p role="status" class="basis-full">{{ message }}</p>
    </div>
  </form>

  <DataBackup class="mt-12" />
</template>
