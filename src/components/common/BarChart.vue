<script setup lang="ts">
/**
 * Thin, reusable Chart.js bar chart themed for the dark UI.
 * Creates the chart on mount, patches data reactively, destroys on unmount.
 */
import type { Chart, ChartConfiguration, ChartDataset } from 'chart.js'
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import type { BarSeries } from '@/types/chart'
import { chartTheme } from '@/utils/chartTheme'
import { loadChart } from '@/utils/loadChart'

type Data = (number | null)[]

const props = withDefaults(
  defineProps<{
    labels: string[]
    series: BarSeries[]
    /** Text alternative for the chart (screen readers). */
    summary: string
    yMax?: number
    yStep?: number
    yFormat?: (value: number) => string
    tooltipTitle?: (index: number) => string
    tooltipLabel?: (seriesIndex: number, value: number | null) => string
    tooltipFooter?: (index: number) => string[]
  }>(),
  {
    yMax: undefined,
    yStep: undefined,
    yFormat: (value: number) => String(value),
    tooltipTitle: undefined,
    tooltipLabel: undefined,
    tooltipFooter: undefined,
  },
)

const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
let chart: Chart<'bar', Data, string> | null = null

function datasets(): ChartDataset<'bar', Data>[] {
  return props.series.map((s) => ({
    label: s.label,
    data: [...s.data],
    backgroundColor: Array.isArray(s.color) ? [...s.color] : s.color,
    hoverBackgroundColor: s.hoverColor ?? (Array.isArray(s.color) ? [...s.color] : s.color),
    borderRadius: 6,
    borderSkipped: false,
    maxBarThickness: 32,
    categoryPercentage: 0.7,
    barPercentage: props.series.length > 1 ? 0.85 : 0.9,
  }))
}

function buildConfig(reduceMotion: boolean): ChartConfiguration<'bar', Data, string> {
  const tick = { color: chartTheme.tick, font: { size: 11, family: chartTheme.fontFamily } }
  return {
    type: 'bar',
    data: { labels: [...props.labels], datasets: datasets() },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: reduceMotion ? false : { duration: 350 },
      layout: { padding: { top: 4 } },
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: { grid: { display: false }, border: { display: false }, ticks: tick },
        y: {
          min: 0,
          max: props.yMax,
          beginAtZero: true,
          border: { display: false },
          grid: { color: chartTheme.grid },
          ticks: { ...tick, stepSize: props.yStep, callback: (value) => props.yFormat(Number(value)) },
        },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: chartTheme.tooltipBg,
          borderColor: chartTheme.tooltipBorder,
          borderWidth: 1,
          titleColor: chartTheme.tooltipTitle,
          bodyColor: chartTheme.tooltipBody,
          footerColor: chartTheme.tooltipBody,
          padding: 10,
          cornerRadius: 8,
          displayColors: props.series.length > 1,
          boxPadding: 4,
          titleFont: { family: chartTheme.fontFamily, weight: 600 },
          bodyFont: { family: chartTheme.fontFamily },
          footerFont: { family: chartTheme.fontFamily, weight: 400 },
          callbacks: {
            title: (items) => (items[0] && props.tooltipTitle ? props.tooltipTitle(items[0].dataIndex) : (items[0]?.label ?? '')),
            label: (item) => {
              const raw = item.raw as number | null
              return props.tooltipLabel ? props.tooltipLabel(item.datasetIndex, raw) : `${item.dataset.label}: ${raw ?? '—'}`
            },
            footer: (items) => (items[0] && props.tooltipFooter ? props.tooltipFooter(items[0].dataIndex) : []),
          },
        },
      },
    },
  }
}

let unmounted = false

onMounted(async () => {
  // Chart.js is loaded on first use, so it stays out of the main bundle.
  const ChartJs = await loadChart()
  if (unmounted || !canvas.value) return
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  chart = new ChartJs(canvas.value, buildConfig(reduceMotion))
})

watch(
  () => [props.labels, props.series, props.yMax] as const,
  () => {
    if (!chart) return
    chart.data.labels = [...props.labels]
    chart.data.datasets = datasets()
    if (chart.options.scales?.y) chart.options.scales.y.max = props.yMax
    chart.update()
  },
  { deep: true },
)

onBeforeUnmount(() => {
  unmounted = true
  chart?.destroy()
  chart = null
})
</script>

<template>
  <figure class="relative w-full">
    <canvas ref="canvas" role="img" :aria-label="summary" />
  </figure>
</template>
