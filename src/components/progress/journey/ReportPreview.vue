<script setup lang="ts">
/** The report on screen: the same model the PDF is made from. */
import { CircleAlert, CircleCheck, Info } from '@lucide/vue'
import BarChart from '@/components/common/BarChart.vue'
import LineChart from '@/components/common/LineChart.vue'
import type { Report, ReportBlock } from '@/services/journey/reports'
import { useJourneyStore } from '@/stores/journey'
import { chartTheme } from '@/utils/chartTheme'
import ChartBlock from '../ChartBlock.vue'
import MiniStat from '../MiniStat.vue'
import PhotoImage from './PhotoImage.vue'

defineProps<{ report: Report }>()
const journey = useJourneyStore()
const photo = (id: string) => journey.photos.find((p) => p.id === id)
const icon = { good: CircleCheck, attention: CircleAlert, neutral: Info }
const tone = { good: 'text-success', attention: 'text-warning', neutral: 'text-ink-faint' }
type ChartOf = Extract<ReportBlock, { type: 'chart' }>
const value = (c: ChartOf, v: number | null | undefined) => (v === null || v === undefined ? 'No record' : `${v}${c.unit === '%' ? '%' : c.unit ? ` ${c.unit}` : ''}`)
const rows = (c: ChartOf) => c.labels.map((l, i) => [l, ...c.series.map((s) => value(c, s.data[i])), ...(c.target ? [value(c, c.target.data[i])] : [])])
const summary = (c: ChartOf) => `${c.title}. The same numbers are in the table below.`
</script>

<template>
  <article class="rounded-lg border border-line p-4 sm:p-6">
    <header class="border-b border-line pb-4">
      <h3 class="break-words text-lg font-semibold text-ink">{{ report.title }}</h3>
      <p class="mt-1 break-words text-sm text-ink-muted">{{ [report.name, report.period, report.challenge].filter(Boolean).join(' · ') }}</p>
      <p v-for="n in report.notes" :key="n" class="mt-1 text-xs text-ink-faint">{{ n }}</p>
    </header>
    <section v-for="s in report.sections" :key="s.id" class="mt-6 space-y-4">
      <h4 class="text-sm font-semibold text-ink">{{ s.title }}</h4>
      <template v-for="(b, i) in s.blocks" :key="i">
        <dl v-if="b.type === 'stats'" class="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4"><MiniStat v-for="x in b.items" :key="x.label" :label="x.label" :value="x.value" :hint="x.hint" /></dl>
        <div v-else-if="b.type === 'table'">
          <p v-if="b.title" class="mb-1.5 text-xs font-medium text-ink-muted">{{ b.title }}</p>
          <div class="overflow-x-auto" tabindex="0" role="region" :aria-label="b.title ?? s.title">
            <table class="w-full text-left text-xs">
              <thead v-if="b.columns.some(Boolean)"><tr class="border-b border-line text-ink-faint"><th v-for="(c, k) in b.columns" :key="k" scope="col" class="py-1.5 pr-3 font-medium">{{ c }}</th></tr></thead>
              <tbody class="divide-y divide-line"><tr v-for="(r, k) in b.rows" :key="k"><td v-for="(c, n) in r" :key="n" class="py-1.5 pr-3 align-top" :class="n ? 'text-ink' : 'text-ink-muted'"><span class="block min-w-16 max-w-72 whitespace-pre-wrap break-words">{{ c }}</span></td></tr></tbody>
            </table>
          </div>
          <p v-if="b.note" class="mt-1.5 text-[11px] text-ink-faint">{{ b.note }}</p>
        </div>
        <ul v-else-if="b.type === 'list'" class="space-y-1.5"><li v-for="x in b.items" :key="x.text" class="flex gap-2 text-sm text-ink"><component :is="icon[x.tone]" class="mt-0.5 size-4 shrink-0" :class="tone[x.tone]" aria-hidden="true" />{{ x.text }}</li></ul>
        <div v-else-if="b.type === 'text'"><p v-if="b.label" class="text-xs font-medium text-ink-muted">{{ b.label }}</p><p class="whitespace-pre-wrap break-words text-sm" :class="b.muted ? 'text-ink-muted' : 'text-ink'">{{ b.text }}</p></div>
        <ChartBlock v-else-if="b.type === 'chart'" :title="b.title" :legend="b.target ? [{ label: b.series[0]?.label ?? '', color: chartTheme.accent }, { label: b.target.label, dashed: true }] : undefined" :columns="['', ...b.series.map((x) => x.label), ...(b.target ? [b.target.label] : [])]" :rows="rows(b)">
          <BarChart v-if="b.kind === 'bar'" class="h-48" :labels="b.labels" :series="b.series.map((x) => ({ ...x, color: chartTheme.accent }))" :target="b.target" :summary="summary(b)" :y-format="(v) => value(b, v)" />
          <LineChart v-else class="h-48" :labels="b.labels" :series="[...b.series.map((x) => ({ ...x, color: chartTheme.accent })), ...(b.target ? [{ ...b.target, color: chartTheme.muted, dashed: true, stepped: true }] : [])]" :summary="summary(b)" :y-format="(v) => value(b, v)" />
        </ChartBlock>
        <ul v-else class="grid grid-cols-2 gap-3 sm:max-w-md"><li v-for="x in b.items" :key="x.photoId"><div class="aspect-3/4 overflow-hidden rounded-lg border border-line bg-surface-2"><PhotoImage v-if="photo(x.photoId)" :photo="photo(x.photoId)!" thumb fit="contain" :alt="x.caption" /></div><p class="mt-1 text-xs text-ink-faint">{{ x.caption }}</p></li></ul>
      </template>
    </section>
  </article>
</template>
