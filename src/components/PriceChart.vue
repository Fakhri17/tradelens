<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import {
  CandlestickSeries,
  createChart,
  createSeriesMarkers,
  HistogramSeries,
  LineSeries,
  LineStyle,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
} from 'lightweight-charts'

import type { IndicatorRow } from '@/core/indicators/indicators'
import type { Candle } from '@/schemas/market'
import { formatCompact, formatDate, formatNumber } from '@/utils/format'

export interface PriceLevel {
  title: string
  price: number
  color: 'average' | 'up' | 'down'
}

const {
  candles,
  indicators,
  emaFastPeriod,
  emaSlowPeriod,
  rsiPeriod,
  rsiLevel,
  strategyName,
  signalDates,
  levels,
  phaseDates,
} = defineProps<{
  candles: Candle[]
  indicators: IndicatorRow[]
  emaFastPeriod: number
  emaSlowPeriod: number
  rsiPeriod: number
  rsiLevel: number
  strategyName: string
  signalDates: string[] | null
  levels: PriceLevel[]
  phaseDates: { buying: string[]; selling: string[] }
}>()

const container = useTemplateRef('container')
const shownIndex = ref(-1)
const readout = computed(() => {
  const candle = candles.at(shownIndex.value)
  const row = indicators.at(shownIndex.value)
  if (!candle || !row) return []
  const show = (value: number | null) => (value === null ? 'Belum ada' : formatNumber(value))
  const signal = signalDates?.includes(candle.date) ? 'Ada' : 'Tidak ada'
  return [
    { label: 'Tanggal', value: formatDate(candle.date) },
    { label: 'Buka', value: formatNumber(candle.open) },
    { label: 'Tertinggi', value: formatNumber(candle.high) },
    { label: 'Terendah', value: formatNumber(candle.low) },
    { label: 'Tutup', value: formatNumber(candle.close) },
    { label: 'Volume', value: formatCompact(candle.volume) },
    { label: `Rata-rata ${emaFastPeriod}`, value: show(row.emaFast), line: 'bg-ema-fast' },
    { label: `Rata-rata ${emaSlowPeriod}`, value: show(row.emaSlow), line: 'bg-ema-slow' },
    { label: `RSI ${rsiPeriod}`, value: show(row.rsi), line: 'bg-muted' },
    { label: `Sinyal ${strategyName}`, value: signalDates ? signal : 'Belum dihitung' },
  ]
})

let chart: IChartApi | undefined
let priceSeries: ISeriesApi<'Candlestick'> | undefined
let volumeSeries: ISeriesApi<'Histogram'> | undefined
let emaFastSeries: ISeriesApi<'Line'> | undefined
let emaSlowSeries: ISeriesApi<'Line'> | undefined
let rsiSeries: ISeriesApi<'Line'> | undefined
let rsiLevelLine: IPriceLine | undefined
let signalMarkers: ISeriesMarkersPluginApi<Time> | undefined
let levelLines: IPriceLine[] = []
let getColor: (name: string) => string

function toLine(key: 'emaFast' | 'emaSlow' | 'rsi') {
  return candles.flatMap(({ date }, index) => {
    const value = indicators[index]?.[key] ?? null
    return value === null ? [] : [{ time: date, value }]
  })
}

function renderSeries() {
  priceSeries?.setData(
    candles.map(({ date, open, high, low, close }) => ({ time: date, open, high, low, close })),
  )
  volumeSeries?.setData(candles.map(({ date, volume }) => ({ time: date, value: volume })))
  emaFastSeries?.setData(toLine('emaFast'))
  emaSlowSeries?.setData(toLine('emaSlow'))
  rsiSeries?.setData(toLine('rsi'))
  rsiLevelLine?.applyOptions({ price: rsiLevel })
  levelLines.forEach((line) => priceSeries?.removePriceLine(line))
  levelLines = levels.flatMap(
    ({ title, price, color }) =>
      priceSeries?.createPriceLine({
        title,
        price,
        color: getColor(color),
        axisLabelTextColor: getColor('surface'),
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
      }) ?? [],
  )
  const markers: SeriesMarker<Time>[] = [
    ...phaseDates.buying.map((time) => ({
      time,
      position: 'belowBar' as const,
      shape: 'arrowUp' as const,
      color: getColor('up'),
      text: 'Akum',
    })),
    ...phaseDates.selling.map((time) => ({
      time,
      position: 'aboveBar' as const,
      shape: 'arrowDown' as const,
      color: getColor('down'),
      text: 'Dist',
    })),
    ...(signalDates ?? []).map((time) => ({
      time,
      position: 'belowBar' as const,
      shape: 'circle' as const,
      color: getColor('accent'),
    })),
  ]
  signalMarkers?.setMarkers(markers.sort((a, b) => String(a.time).localeCompare(String(b.time))))
}

onMounted(() => {
  if (!container.value) return
  const styles = getComputedStyle(document.documentElement)
  const color = (name: string) => styles.getPropertyValue(`--color-${name}`).trim()
  getColor = color

  chart = createChart(container.value, {
    autoSize: true,
    layout: {
      background: { color: color('surface') },
      textColor: color('muted'),
      fontFamily: getComputedStyle(container.value).fontFamily,
      panes: { separatorColor: color('line'), enableResize: false },
    },
    grid: { vertLines: { visible: false }, horzLines: { color: color('line') } },
    rightPriceScale: { borderColor: color('line') },
    // Keeps the newest candles clear of the price level titles at the right edge.
    timeScale: { borderColor: color('line'), rightOffset: 15 },
    localization: { locale: 'id-ID', dateFormat: 'dd MMM yyyy' },
    handleScroll: { vertTouchDrag: false },
  })

  priceSeries = chart.addSeries(CandlestickSeries, {
    upColor: color('surface'),
    borderUpColor: color('up'),
    wickUpColor: color('up'),
    downColor: color('down'),
    borderDownColor: color('down'),
    wickDownColor: color('down'),
    priceLineColor: color('muted'),
    priceFormat: { type: 'custom', minMove: 1, formatter: formatNumber },
  })
  const lineOptions = {
    lineWidth: 2,
    priceLineVisible: false,
    lastValueVisible: false,
    crosshairMarkerVisible: false,
  } as const
  emaSlowSeries = chart.addSeries(LineSeries, { ...lineOptions, color: color('ema-slow') })
  emaFastSeries = chart.addSeries(LineSeries, { ...lineOptions, color: color('ema-fast') })
  volumeSeries = chart.addSeries(
    HistogramSeries,
    {
      color: color('volume'),
      priceFormat: { type: 'custom', minMove: 1, formatter: formatCompact },
      priceLineVisible: false,
      lastValueVisible: false,
    },
    1,
  )
  rsiSeries = chart.addSeries(
    LineSeries,
    {
      ...lineOptions,
      color: color('muted'),
      priceFormat: { type: 'custom', minMove: 1, formatter: formatNumber },
      autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }),
    },
    2,
  )
  rsiLevelLine = rsiSeries.createPriceLine({
    price: rsiLevel,
    color: color('muted'),
    lineWidth: 1,
    lineStyle: LineStyle.Dashed,
  })
  signalMarkers = createSeriesMarkers(priceSeries)
  chart.panes()[0]?.setStretchFactor(4)
  chart.panes()[1]?.setStretchFactor(1)
  chart.panes()[2]?.setStretchFactor(1)
  chart.subscribeCrosshairMove(({ time }) => {
    shownIndex.value = candles.findIndex(({ date }) => date === time)
  })
  renderSeries()
})

watch(() => [candles, indicators, signalDates, rsiLevel, levels, phaseDates], renderSeries)

onBeforeUnmount(() => chart?.remove())
</script>

<template>
  <figure>
    <dl class="grid grid-cols-3 gap-x-4 gap-y-2 border-y border-line py-3 sm:grid-cols-5">
      <div v-for="{ label, value, line } in readout" :key="label">
        <dt class="text-sm whitespace-nowrap text-muted">
          {{ label }}
          <span v-if="line" class="ml-1 inline-block h-0.5 w-4 align-middle" :class="line"></span>
        </dt>
        <dd class="font-semibold">{{ value }}</dd>
      </div>
    </dl>
    <div ref="container" class="h-[28rem] bg-surface sm:h-[36rem]"></div>
    <p class="mt-3 max-w-prose text-sm text-muted">
      Sentuh grafiknya atau arahkan kursor ke sana untuk melihat angka di hari lain.
    </p>
    <p class="mt-1 max-w-prose">
      <template v-if="!signalDates">
        Tanda sinyal {{ strategyName }} belum bisa dihitung karena data IHSG belum ada.
      </template>
      <template v-else-if="signalDates.length">
        <span
          class="mr-1 inline-block size-2.5 rounded-full bg-accent align-middle"
          aria-hidden="true"
        ></span>
        Titik di bawah grafik menandai {{ signalDates.length }} hari yang memenuhi semua syarat
        {{ strategyName }}, terakhir {{ formatDate(signalDates.at(-1)!) }}. Titik ini bukan ajakan
        beli, dan tidak menunjukkan akhirnya untung atau rugi.
      </template>
      <template v-else>
        Di riwayat ini belum pernah ada hari yang memenuhi semua syarat {{ strategyName }}.
      </template>
    </p>
    <p class="mt-1 max-w-prose">
      Panah Akum menandai hari pertama akumulasi senyap, panah Dist hari pertama distribusi
      terselubung. Dua-duanya perkiraan dari harga dan volume 20 hari.
    </p>
    <details class="mt-1 max-w-prose text-sm text-muted">
      <summary class="py-3 hover:text-ink">Cara membaca grafik ini</summary>
      <ul class="list-disc space-y-1 pb-2 pl-5">
        <li>
          Satu batang untuk satu hari. Batang hijau kosong berarti harga tutupnya naik atau sama
          dengan harga buka, batang merah isi berarti turun.
        </li>
        <li>
          Garis biru adalah rata-rata harga {{ emaFastPeriod }} hari, garis oranye rata-rata
          {{ emaSlowPeriod }} hari (EMA). Garis putus-putus menunjukkan harga rata-rata beli, batas
          rugi, dan target.
        </li>
        <li>Bagian tengah adalah volume, jumlah lembar saham yang diperdagangkan hari itu.</li>
        <li>
          Bagian bawah adalah RSI, tenaga beli dari 0 sampai 100. Garis putus-putus di
          {{ formatNumber(rsiLevel) }} dipakai oleh Swing.
        </li>
      </ul>
    </details>
  </figure>
</template>
