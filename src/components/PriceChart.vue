<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import {
  CandlestickSeries,
  createChart,
  HistogramSeries,
  LineSeries,
  type IChartApi,
  type ISeriesApi,
} from 'lightweight-charts'

import type { IndicatorRow } from '@/core/indicators/indicators'
import type { Candle } from '@/schemas/market'
import { formatCompact, formatDate, formatNumber } from '@/utils/format'

const { candles, indicators, emaFastPeriod, emaSlowPeriod } = defineProps<{
  candles: Candle[]
  indicators: IndicatorRow[]
  emaFastPeriod: number
  emaSlowPeriod: number
}>()

const container = useTemplateRef('container')
const shownIndex = ref(-1)
const readout = computed(() => {
  const candle = candles.at(shownIndex.value)
  const row = indicators.at(shownIndex.value)
  if (!candle || !row) return []
  const formatEma = (value: number | null) => (value === null ? 'Belum ada' : formatNumber(value))
  return [
    { label: 'Tanggal', value: formatDate(candle.date) },
    { label: 'Buka', value: formatNumber(candle.open) },
    { label: 'Tertinggi', value: formatNumber(candle.high) },
    { label: 'Terendah', value: formatNumber(candle.low) },
    { label: 'Tutup', value: formatNumber(candle.close) },
    { label: 'Volume', value: formatCompact(candle.volume) },
    { label: `EMA ${emaFastPeriod}`, value: formatEma(row.emaFast), line: 'bg-ema-fast' },
    { label: `EMA ${emaSlowPeriod}`, value: formatEma(row.emaSlow), line: 'bg-ema-slow' },
  ]
})

let chart: IChartApi | undefined
let priceSeries: ISeriesApi<'Candlestick'> | undefined
let volumeSeries: ISeriesApi<'Histogram'> | undefined
let emaFastSeries: ISeriesApi<'Line'> | undefined
let emaSlowSeries: ISeriesApi<'Line'> | undefined

function toLine(key: 'emaFast' | 'emaSlow') {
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
}

onMounted(() => {
  if (!container.value) return
  const styles = getComputedStyle(document.documentElement)
  const color = (name: string) => styles.getPropertyValue(`--color-${name}`).trim()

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
    timeScale: { borderColor: color('line') },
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
    priceLineColor: color('accent'),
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
  chart.panes()[0]?.setStretchFactor(3)
  chart.panes()[1]?.setStretchFactor(1)
  chart.subscribeCrosshairMove(({ time }) => {
    shownIndex.value = candles.findIndex(({ date }) => date === time)
  })
  renderSeries()
})

watch(() => [candles, indicators], renderSeries)

onBeforeUnmount(() => chart?.remove())
</script>

<template>
  <figure>
    <dl class="grid grid-cols-3 gap-x-4 gap-y-2 border-y border-line py-3 sm:grid-cols-8">
      <div v-for="{ label, value, line } in readout" :key="label">
        <dt class="text-sm whitespace-nowrap text-muted">
          {{ label }}
          <span v-if="line" class="ml-1 inline-block h-0.5 w-4 align-middle" :class="line"></span>
        </dt>
        <dd class="font-semibold">{{ value }}</dd>
      </div>
    </dl>
    <div ref="container" class="h-96 bg-surface sm:h-[30rem]"></div>
    <figcaption class="mt-2 text-sm text-muted">
      Badan kosong hijau: harga tutup di atas atau sama dengan harga buka. Badan isi merah: tutup di
      bawah buka. Batang abu-abu: volume dalam lembar. Sentuh atau arahkan kursor ke grafik untuk
      melihat angka hari lain.
    </figcaption>
  </figure>
</template>
