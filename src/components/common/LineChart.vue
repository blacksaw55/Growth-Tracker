<script setup lang="ts">
/**
 * Small Chart.js line chart for trends (e.g. body weight), themed for the
 * dark UI. Gaps (`null`) are never drawn as zero: ordinary lines continue
 * past them, stepped ones stop.
 */
import type { Chart, ChartConfiguration, ChartDataset } from 'chart.js'
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import type { LineSeries } from '@/types/chart'
import { chartTheme } from '@/utils/chartTheme'
import { loadChart } from '@/utils/loadChart'

type Data = (number | null)[]

const props = withDefaults(
  defineProps<{
    labels: string[]
    series: LineSeries[]
    summary: string
    yFormat?: (value: number) => string
    tooltipLabel?: (seriesIndex: number, value: number | null) => string
  }>(),
  { yFormat: (v: number) => String(v), tooltipLabel: undefined },
)

const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
let chart: Chart<'line', Data, string> | null = null

function datasets(): ChartDataset<'line', Data>[] {
  return props.series.map((s) => ({
    label: s.label,
    data: [...s.data],
    borderColor: s.color,
    backgroundColor: s.color,
    borderWidth: 2,
    borderDash: s.dashed ? [5, 4] : [],
    // A single known value between gaps would be invisible as a line.
    pointRadius: s.stepped ? s.data.map((v, i) => (v !== null && (s.data[i - 1] ?? null) === null && (s.data[i + 1] ?? null) === null ? 3 : 0)) : s.points === false ? 0 : 3,
    pointHoverRadius: 5,
    tension: s.stepped ? 0 : 0.25,
    stepped: s.stepped ?? false,
    spanGaps: !s.stepped,
  }))
}

function buildConfig(reduceMotion: boolean): ChartConfiguration<'line', Data, string> {
  const tick = { color: chartTheme.tick, font: { size: 11, family: chartTheme.fontFamily } }
  return {
    type: 'line',
    data: { labels: [...props.labels], datasets: datasets() },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: reduceMotion ? false : { duration: 350 },
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: { grid: { display: false }, border: { display: false }, ticks: { ...tick, maxRotation: 0, autoSkipPadding: 12 } },
        y: { border: { display: false }, grid: { color: chartTheme.grid }, ticks: { ...tick, callback: (v) => props.yFormat(Number(v)) } },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: chartTheme.tooltipBg,
          borderColor: chartTheme.tooltipBorder,
          borderWidth: 1,
          titleColor: chartTheme.tooltipTitle,
          bodyColor: chartTheme.tooltipBody,
          padding: 10,
          cornerRadius: 8,
          boxPadding: 4,
          callbacks: {
            label: (item) => {
              const raw = item.raw as number | null
              return props.tooltipLabel ? props.tooltipLabel(item.datasetIndex, raw) : `${item.dataset.label}: ${raw ?? '—'}`
            },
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
  chart = new ChartJs(canvas.value, buildConfig(window.matchMedia('(prefers-reduced-motion: reduce)').matches))
  // Measure once more after the first frame: a phone turned while the chart was being made keeps the old width otherwise.
  requestAnimationFrame(() => chart?.resize())
})

watch(
  () => [props.labels, props.series] as const,
  () => {
    if (!chart) return
    chart.data.labels = [...props.labels]
    chart.data.datasets = datasets()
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
    <canvas ref="canvas" class="max-w-full" role="img" :aria-label="summary" />
  </figure>
</template>
