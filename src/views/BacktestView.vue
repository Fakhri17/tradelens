<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { RouterLink } from 'vue-router'

import BacktestDetail from '@/components/BacktestDetail.vue'
import BacktestMetrics from '@/components/BacktestMetrics.vue'
import StrategyComparison from '@/components/StrategyComparison.vue'
import StrategyPicker from '@/components/StrategyPicker.vue'
import { useStrategyQuery } from '@/composables/useStrategyQuery'
import { autoRejectionRules, holidayCalendars, tickSizes } from '@/config/exchange'
import { lq45 } from '@/config/stocks'
import { strategyLabels } from '@/config/strategies'
import type { PeriodResult } from '@/core/backtest/runBacktest'
import { MAX_SHARE_OF_DAILY_VALUE } from '@/core/backtest/backtestStock'
import { getWarnings, type Warning } from '@/core/metrics/metrics'
import { getMinimumCandles } from '@/core/strategies/strategies'
import { stockCodeSchema } from '@/schemas/market'
import type { Settings } from '@/schemas/settings'
import type { StrategyName } from '@/schemas/strategy'
import { LQ45_SCOPE, useBacktestStore } from '@/stores/backtest'
import { useSettingsStore } from '@/stores/settings'
import {
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
  formatSignedRupiah,
} from '@/utils/format'

const { initialCode } = defineProps<{ initialCode: string | null }>()

const store = useBacktestStore()
const { run, records, progress, error } = storeToRefs(store)
const { settings } = storeToRefs(useSettingsStore())

const strategy = useStrategyQuery()
const scopeType = ref<'lq45' | 'stock'>(initialCode ? 'stock' : 'lq45')
const code = ref(initialCode ?? '')
const shownPeriod = ref<'inSample' | 'outOfSample'>('inSample')
const saveError = ref('')

const isVerified = [tickSizes, ...autoRejectionRules, ...holidayCalendars].every(
  ({ verified }) => verified,
)

// Ranking weights and the rules of other strategies never change this backtest.
const toComparable = (used: StrategyName, { general, backtest, ...rules }: Settings) =>
  JSON.stringify([general, rules[used], backtest])

const isOutdated = computed(
  () =>
    run.value &&
    toComparable(run.value.strategy, run.value.settings) !==
      toComparable(run.value.strategy, settings.value),
)
const earlierTests = computed(() => {
  const current = run.value
  if (!current) return 0
  const used = toComparable(current.strategy, current.settings)
  return records.value.filter(
    (record) =>
      record.strategy === current.strategy &&
      record.scope === current.scope &&
      toComparable(record.strategy, record.settings) !== used,
  ).length
})
const shownResult = computed(() => {
  if (!run.value) return null
  return shownPeriod.value === 'outOfSample' && run.value.outOfSample
    ? run.value.outOfSample
    : run.value.inSample
})
const hasSplit = computed(() =>
  run.value?.datasets.some(({ corporateActions }) =>
    corporateActions.some(({ type }) => type === 'split'),
  ),
)

function start() {
  saveError.value = ''
  shownPeriod.value = 'inSample'
  const scope = scopeType.value === 'lq45' ? LQ45_SCOPE : stockCodeSchema.parse(code.value)
  return store.start(strategy.value, scope, settings.value)
}

async function testOutOfSample() {
  try {
    await store.testOutOfSample()
  } catch {
    saveError.value =
      'Hasil uji tidak bisa disimpan di browser ini, jadi riwayatnya hilang setelah halaman ditutup.'
  }
  shownPeriod.value = 'outOfSample'
}

function describeSettings(used: StrategyName, settings: Settings) {
  const { general, swing, bpjs, bsjp, backtest } = settings
  const format = formatNumber
  const { volumeMultiplier, volumePeriod } = settings[used]
  const rules: Record<StrategyName, string[]> = {
    swing: [
      `EMA ${swing.emaFast} dan ${swing.emaSlow}`,
      `RSI ${swing.rsiPeriod} melewati ${format(swing.rsiLevel)}`,
      `stop ${format(swing.stopAtrMultiplier)} kali ATR ${swing.atrPeriod}`,
      `target ${format(swing.riskReward)} kali jarak stop`,
      `maksimal ${swing.maxHoldingDays} hari`,
    ],
    bpjs: [
      `EMA ${bpjs.emaPeriod}`,
      `posisi penutupan minimal ${format(bpjs.minRangePositionPercent)}%`,
      `batal kalau gap di atas ${format(bpjs.maxGapPercent)}%`,
      `stop ${format(bpjs.stopPercent)}%`,
      `target ${format(bpjs.targetPercent)}%`,
    ],
    bsjp: [
      `EMA ${bsjp.emaPeriod}`,
      `posisi harga minimal ${format(bsjp.minRangePositionPercent)}%`,
      bsjp.rejectUpperLimit ? 'ditolak kalau menyentuh ARA' : 'tanpa filter ARA',
    ],
  }
  return [
    ...rules[used],
    `volume di atas ${format(volumeMultiplier)} kali rata-rata ${volumePeriod} hari`,
    `nilai transaksi minimal Rp ${format(general.minAverageValueBillion)} miliar`,
    general.rejectBearishMarket ? 'ditolak saat IHSG Bearish' : 'tanpa filter IHSG',
    `fee ${format(general.buyFeePercent)}% dan ${format(general.sellFeePercent)}%`,
    `slippage ${general.slippageTicks} fraksi`,
    `Rp ${format(backtest.capitalPerStockMillion)} juta per saham`,
  ].join(', ')
}

function describeWarnings({ metrics }: PeriodResult, { backtest }: Settings) {
  const texts: Record<Warning, string> = {
    noTrades: 'Tidak ada trade selesai, jadi belum bisa disimpulkan apa pun.',
    fewTrades: `Hanya ${metrics.trades} trade. Di bawah 30 trade, hasilnya mudah berubah karena kebetulan.`,
    unprofitable:
      'Rugi setelah biaya: laba bersih dan expectancy negatif, profit factor di bawah 1.',
    deepDrawdown: `Drawdown melewati batas ${formatNumber(backtest.maxDrawdownPercent)}%.`,
  }
  return getWarnings(metrics, backtest.maxDrawdownPercent).map((warning) => texts[warning])
}

const formatPeriod = (from: string, to: string) => `${formatDate(from)} sampai ${formatDate(to)}`

store.loadRecords()
onBeforeUnmount(store.cancel)
</script>

<template>
  <h1 class="text-2xl font-bold">Backtest</h1>
  <p class="mt-2 max-w-prose text-muted">
    Menguji aturan strategi pada harga masa lalu, setelah fee dan slippage. Hasil masa lalu tidak
    menjamin hasil berikutnya.
  </p>

  <form class="mt-6 flex flex-wrap items-end gap-x-8 gap-y-4" @submit.prevent="start">
    <StrategyPicker v-model="strategy" class="basis-full" />
    <fieldset class="flex flex-wrap gap-x-6">
      <legend class="text-sm text-muted">Saham yang diuji</legend>
      <label class="flex min-h-11 items-center gap-2">
        <input v-model="scopeType" type="radio" value="lq45" class="size-5 accent-accent" />
        Semua LQ45, {{ lq45.codes.length }} saham
      </label>
      <label class="flex min-h-11 items-center gap-2">
        <input v-model="scopeType" type="radio" value="stock" class="size-5 accent-accent" />
        Satu saham
      </label>
    </fieldset>
    <div v-if="scopeType === 'stock'">
      <label for="backtest-code" class="block text-sm text-muted">Kode yang diuji, 4 huruf</label>
      <input
        id="backtest-code"
        v-model="code"
        type="text"
        required
        maxlength="4"
        pattern="[A-Za-z]{4}"
        title="Isi 4 huruf, contohnya BBRI"
        autocomplete="off"
        autocapitalize="characters"
        spellcheck="false"
        class="mt-1 h-11 w-32 rounded border border-muted bg-surface px-3 uppercase"
      />
    </div>
    <button
      type="submit"
      :disabled="progress !== null"
      class="h-11 rounded bg-accent px-4 font-semibold text-on-accent hover:bg-accent-strong active:underline disabled:bg-line disabled:text-muted"
    >
      Jalankan backtest
    </button>
  </form>

  <p role="status" class="sr-only">
    {{ progress ? 'Mengambil harga saham.' : run ? 'Backtest selesai.' : '' }}
  </p>

  <div v-if="progress" class="mt-8">
    <label for="load-progress">
      Mengambil harga, {{ progress.done }} dari {{ progress.total }} saham selesai.
    </label>
    <div class="mt-2 flex flex-wrap items-center gap-4">
      <progress
        id="load-progress"
        :value="progress.done"
        :max="progress.total"
        class="h-3 w-64 max-w-full accent-accent"
      ></progress>
      <button
        type="button"
        class="h-11 rounded border border-accent px-4 font-semibold text-accent hover:bg-accent hover:text-on-accent active:bg-accent-strong"
        @click="store.cancel"
      >
        Batalkan
      </button>
    </div>
  </div>

  <div v-else-if="error" role="alert" class="mt-8">
    <p class="font-semibold text-down">Backtest tidak bisa dijalankan. {{ error }}</p>
  </div>

  <template v-else-if="run && shownResult">
    <section class="mt-10" aria-labelledby="result-title">
      <h2 id="result-title" class="text-lg font-bold">
        Hasil {{ strategyLabels[run.strategy].name }}, {{ run.scope
        }}<template v-if="run.datasets.length > 1">, {{ run.datasets.length }} saham</template>
      </h2>
      <p class="mt-1 max-w-prose text-sm text-muted">
        {{ describeSettings(run.strategy, run.settings) }}.
      </p>
      <p v-if="run.strategy === 'bsjp'" class="mt-2 max-w-prose">
        <strong>Perkiraan kasar (proxy), bukan uji intraday.</strong> Sinyal dan harga beli di sini
        sama-sama memakai harga tutup. Kenyataannya Anda membeli sebelum bursa tutup, saat harga dan
        volume akhir belum diketahui, jadi sebagian sinyal dan harga belinya akan berbeda.
      </p>
      <p v-if="isOutdated" class="mt-2 font-semibold">
        Pengaturan sudah berubah sejak backtest ini dijalankan. Jalankan lagi untuk memakai yang
        baru.
      </p>
      <p v-if="run.failures.length" role="alert" class="mt-2 font-semibold text-down">
        {{ run.failures.length }} saham tidak ikut diuji karena datanya gagal diambil:
        {{ run.failures.map((failure) => failure.code).join(', ') }}. Jalankan lagi untuk mencoba
        ulang.
      </p>
      <p v-if="run.inSample.untestedCodes.length" class="mt-2">
        Data tidak mencukupi di data awal untuk {{ run.inSample.untestedCodes.join(', ') }}. Uji
        baru dimulai setelah {{ getMinimumCandles(run.strategy, run.settings) }} hari bursa.
      </p>

      <div class="mt-6 grid gap-x-10 gap-y-8 md:grid-cols-2">
        <section aria-labelledby="in-sample-title">
          <h3 id="in-sample-title" class="font-bold">Data awal, 70% pertama</h3>
          <p class="mt-1 text-4xl font-bold tracking-tight">
            {{ formatSignedRupiah(run.inSample.metrics.netProfit) }}
          </p>
          <p class="mt-1">
            Laba bersih dari {{ run.inSample.metrics.trades }} trade,
            {{
              formatPeriod(
                run.inSample.firstTestedDate ?? run.inSample.period.from,
                run.inSample.period.to,
              )
            }}.
          </p>
          <ul class="mt-2 list-disc pl-5">
            <li v-for="text in describeWarnings(run.inSample, run.settings)" :key="text">
              {{ text }}
            </li>
          </ul>
        </section>

        <section aria-labelledby="out-of-sample-title">
          <h3 id="out-of-sample-title" class="font-bold">Data akhir, 30% terakhir</h3>
          <template v-if="run.outOfSample">
            <p class="mt-1 text-4xl font-bold tracking-tight">
              {{ formatSignedRupiah(run.outOfSample.metrics.netProfit) }}
            </p>
            <p class="mt-1">
              Laba bersih dari {{ run.outOfSample.metrics.trades }} trade,
              {{ formatPeriod(run.outOfSample.period.from, run.outOfSample.period.to) }}.
            </p>
            <ul class="mt-2 list-disc pl-5">
              <li v-for="text in describeWarnings(run.outOfSample, run.settings)" :key="text">
                {{ text }}
              </li>
            </ul>
          </template>
          <template v-else>
            <p class="mt-1">
              Belum diuji. Cari pengaturan yang cocok memakai data awal saja, lalu uji sekali di
              {{ formatPeriod(run.periods.outOfSample.from, run.periods.outOfSample.to) }}.
            </p>
            <button
              type="button"
              class="mt-3 min-h-11 rounded border border-accent px-4 py-2 font-semibold text-accent hover:bg-accent hover:text-on-accent active:bg-accent-strong"
              @click="testOutOfSample"
            >
              Kunci pengaturan dan uji data akhir
            </button>
          </template>
          <p v-if="earlierTests" class="mt-3">
            <strong>Data akhir ini sudah pernah dilihat</strong> dengan pengaturan lain,
            {{ earlierTests }} kali. Makin sering diulang, makin besar kemungkinan hasil bagusnya
            hanya kebetulan.
          </p>
          <p role="status" class="mt-2">{{ saveError }}</p>
        </section>
      </div>

      <BacktestMetrics class="mt-8" :in-sample="run.inSample" :out-of-sample="run.outOfSample" />
    </section>

    <section class="mt-10" aria-labelledby="detail-title">
      <h2 id="detail-title" class="text-lg font-bold">Rincian</h2>
      <fieldset v-if="run.outOfSample" class="mt-1 flex flex-wrap gap-x-6">
        <legend class="sr-only">Periode yang ditampilkan</legend>
        <label class="flex min-h-11 items-center gap-2">
          <input v-model="shownPeriod" type="radio" value="inSample" class="size-5 accent-accent" />
          Data awal
        </label>
        <label class="flex min-h-11 items-center gap-2">
          <input
            v-model="shownPeriod"
            type="radio"
            value="outOfSample"
            class="size-5 accent-accent"
          />
          Data akhir
        </label>
      </fieldset>
      <BacktestDetail class="mt-4" :strategy="run.strategy" :result="shownResult" />
    </section>

    <StrategyComparison v-if="run.comparison" class="mt-10" :comparison="run.comparison" />

    <section class="mt-10 max-w-prose" aria-labelledby="method-title">
      <h2 id="method-title" class="text-lg font-bold">Cara hitung dan batasannya</h2>
      <ul class="mt-2 list-disc space-y-2 pl-5">
        <li v-if="run.strategy === 'swing'">
          Beli di harga buka hari bursa setelah sinyal. Stop aktif sejak hari beli, target sejak
          hari kedua. Kalau keduanya kena di hari yang sama, dianggap kena stop lebih dulu.
        </li>
        <li v-else-if="run.strategy === 'bsjp'">
          Beli di harga tutup hari sinyal, lalu jual di harga buka hari bursa berikutnya. Tidak ada
          stop dan target. Uang hasil jual pagi dianggap bisa dipakai membeli lagi sore itu.
        </li>
        <li v-else>
          Beli di harga buka hari bursa setelah sinyal, lalu jual di hari yang sama: di stop, di
          target, atau saat penutupan. Data harian tidak menunjukkan urutan harga dalam sehari.
          Kalau stop dan target sama-sama kena, dianggap kena stop lebih dulu.
        </li>
        <li v-if="run.strategy !== 'bsjp'">
          Uang hasil jual dianggap langsung bisa dipakai lagi di hari bursa berikutnya.
        </li>
        <li>
          Kalau harga terkunci di batas bawah (ARB) atau saham tidak diperdagangkan, posisi baru
          dijual di hari berikutnya yang memungkinkan.
        </li>
        <li>
          Setiap saham punya modal sendiri dan paling banyak satu posisi. Order dibatasi
          {{ formatPercent(MAX_SHARE_OF_DAILY_VALUE) }} dari nilai transaksi harian. Ini statistik
          gabungan, bukan simulasi portofolio.
        </li>
        <li v-if="run.scope === LQ45_SCOPE">
          Daftar LQ45 yang dipakai baru berlaku {{ formatDate(lq45.effectiveFrom) }}. Saham yang
          sudah keluar dari LQ45 tidak ikut diuji, jadi hasilnya cenderung terlihat lebih bagus dari
          kenyataan.
        </li>
        <li v-if="hasSplit">
          Ada saham yang pernah split. Fraksi harga dan lot sebelum tanggal split dihitung dari
          harga yang sudah disesuaikan, jadi hanya perkiraan.
        </li>
        <li v-if="!isVerified">
          Fraksi harga, batas ARA dan ARB, serta hari libur bursa BELUM DIVERIFIKASI ke idx.co.id.
        </li>
      </ul>
    </section>
  </template>

  <p v-else class="mt-8 max-w-prose">
    Belum ada hasil. Pilih saham, lalu jalankan backtest. Pengujian memakai harga harian sekitar 2
    tahun terakhir dan
    <RouterLink
      :to="{ name: 'settings' }"
      class="font-semibold text-accent underline hover:text-accent-strong active:no-underline"
      >pengaturan Anda</RouterLink
    >.
  </p>

  <section v-if="records.length" class="mt-10" aria-labelledby="record-title">
    <h2 id="record-title" class="text-lg font-bold">Riwayat uji data akhir</h2>
    <div
      class="mt-2 overflow-x-auto"
      tabindex="0"
      role="region"
      aria-label="Tabel riwayat uji data akhir"
    >
      <table class="w-full min-w-3xl text-right align-baseline">
        <thead class="text-sm text-muted">
          <tr class="border-b border-line">
            <th scope="col" class="py-2 text-left font-normal">Diuji</th>
            <th scope="col" class="py-2 text-left font-normal">Pengaturan</th>
            <th scope="col" class="py-2 pl-4 font-normal">Data awal</th>
            <th scope="col" class="py-2 pl-4 font-normal">Data akhir</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="record in records" :key="record.testedAt" class="border-b border-line">
            <th scope="row" class="py-2 pr-4 text-left align-top whitespace-nowrap">
              {{ strategyLabels[record.strategy].name }}, {{ record.scope }}
              <span class="block text-sm font-normal text-muted">
                {{ formatDateTime(record.testedAt) }}
              </span>
            </th>
            <td class="py-2 text-left align-top text-sm">
              {{ describeSettings(record.strategy, record.settings) }}
            </td>
            <td
              v-for="(metrics, period) in {
                inSample: record.inSample,
                outOfSample: record.outOfSample,
              }"
              :key="period"
              class="py-2 pl-4 align-top whitespace-nowrap"
            >
              <span class="font-semibold">{{ formatSignedRupiah(metrics.netProfit) }}</span>
              <span class="block text-sm text-muted">{{ metrics.trades }} trade</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
