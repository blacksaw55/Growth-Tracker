<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import LineChart from '@/components/common/LineChart.vue'
import { weightReport, type AnalyticsSource, type DateRange } from '@/services/analytics'
import { checkPlateau, rollingAverage, sortEntries, weightProgress } from '@/services/weight'
import { chartTheme } from '@/utils/chartTheme'
import ChartBlock from './ChartBlock.vue'
import { dayLabel, kg, shortDate, signed } from './format'
import MetricTable, { type Metric } from './MetricTable.vue'
import MiniStat from './MiniStat.vue'

const props = defineProps<{ source: AnalyticsSource; range: DateRange }>()
const all = computed(() => sortEntries(props.source.weights))
const r = computed(() => weightReport(props.source, props.range))
const points = computed(() => r.value.points)
const last = computed(() => points.value.at(-1) ?? null)

// All time: today's goals and every weigh-in, whatever period is selected.
const goals = computed(() => props.source.goalsOn(props.source.today).goals)
const overall = computed(() => weightProgress(all.value, goals.value.startWeightKg, goals.value.targetWeightKg))
const plateau = computed(() => checkPlateau(all.value, props.source.today))

/** 7-day average on each weigh-in day; only where at least 2 weigh-ins make it one. */
const average = computed(() => points.value.map((e) => { const a = rollingAverage(all.value, e.date); return a.entries >= 2 ? a.averageKg : null }))
const text = (v: number | null | undefined) => (v === null || v === undefined ? '—' : kg(v))
const goalText = (v: number | null) => (v === null ? 'Not recorded' : kg(v))

const targetHint = computed(() => {
  const { progress, endGoals, movedAway } = r.value
  if (!endGoals) return 'Not recorded for this period'
  if (!last.value) return 'No weigh-ins to compare'
  if (!progress) return 'Start and target are the same'
  if (progress.percent === 100) return 'Reached'
  const left = `${kg(Math.abs(progress.remainingKg ?? 0))} to go`
  return movedAway ? `${left} · further away than the start weight` : `${left} · ${progress.percent}% of the way from ${kg(progress.startKg)}`
})
const unknownNote = computed(() => {
  if (!points.value.some((p) => p.targetKg === null)) return null
  return r.value.goalsKnownFrom
    ? `Targets before ${dayLabel(r.value.goalsKnownFrom)} weren’t recorded, so no target or start line is drawn for those weigh-ins.`
    : 'Targets weren’t recorded in this period, so no target or start line is drawn.'
})
const toMetrics = (list: typeof r.value.weeks): Metric[] =>
  [...list].reverse().map((p) => ({ label: p.partial ? `${p.label} (part)` : p.label, now: kg(p.averageKg), before: String(p.entries), change: p.changeKg === null ? undefined : signed(p.changeKg, kg) }))
const weeks = computed(() => toMetrics(r.value.weeks))
const months = computed(() => toMetrics(r.value.months))
const plateauText = computed(() => {
  if (!plateau.value.enoughData) return 'Not enough weigh-ins yet to see a two-week trend (at least 2 in each week compared).'
  const change = (plateau.value.recentKg ?? 0) - (plateau.value.earlierKg ?? 0)
  return plateau.value.stalled ? `Your 7-day average hasn’t gone up in two weeks (${signed(change, kg)}).` : `Your 7-day average is ${signed(change, kg)} compared with two weeks ago.`
})
const summary = computed(() => {
  const p = r.value
  const target = p.endGoals ? `Target on ${shortDate(p.end)}: ${kg(p.endGoals.targetKg)}.` : 'The target of this period wasn’t recorded.'
  return `${points.value.length} weigh-ins. Last ${text(last.value?.weightKg)}. ${target} ${p.targetChanges.map((c) => `Target changed from ${kg(c.fromKg)} to ${kg(c.toKg)} on ${shortDate(c.date)}.`).join(' ')}`.trim()
})
</script>

<template>
  <BaseCard title="Weight" description="Only your real weigh-ins. Days without one are left empty and nothing is predicted.">
    <h3 class="text-xs font-medium text-ink-muted">Selected period</h3>
    <dl class="mt-2 grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
      <MiniStat label="First weigh-in" :value="text(points[0]?.weightKg)" :hint="points[0] ? dayLabel(points[0].date) : 'None in this period'" />
      <MiniStat label="Last weigh-in" :value="text(last?.weightKg)" :hint="last ? dayLabel(last.date) : undefined" />
      <MiniStat label="Change in this period" :value="r.changeKg === null ? '—' : signed(r.changeKg, kg)" :hint="r.changeKg === null ? 'Needs two weigh-ins' : `Average ${text(r.averageKg)}`" />
      <MiniStat :label="`Target on ${shortDate(r.end)}`" :value="r.endGoals ? kg(r.endGoals.targetKg) : '—'" :hint="targetHint" />
    </dl>
    <ul v-if="r.targetChanges.length" class="mt-3 space-y-1 text-xs text-ink-muted">
      <li v-for="c in r.targetChanges" :key="c.date">Target changed from {{ kg(c.fromKg) }} to {{ kg(c.toKg) }} on {{ dayLabel(c.date) }}.</li>
    </ul>
    <ChartBlock
      class="mt-6" title="Weigh-ins in this period"
      :legend="[{ label: 'Weigh-in', color: chartTheme.accent }, { label: '7-day average', color: chartTheme.tooltipTitle }, { label: 'Target that day', color: chartTheme.success }, { label: 'Start weight that day', dashed: true }]"
      :columns="['Date', 'Weight', '7-day average', 'Target that day', 'Start weight that day']" :rows="points.map((e, i) => [dayLabel(e.date), kg(e.weightKg), text(average[i]), goalText(e.targetKg), goalText(e.startKg)])"
      :empty="points.length ? undefined : 'No weigh-ins in this period.'"
    >
      <LineChart
        class="h-60" :labels="points.map((e) => shortDate(e.date))"
        :series="[
          { label: 'Weigh-in', data: points.map((e) => e.weightKg), color: chartTheme.accent },
          { label: '7-day average', data: average, color: chartTheme.tooltipTitle, points: false },
          { label: 'Target that day', data: points.map((e) => e.targetKg), color: chartTheme.success, stepped: true },
          { label: 'Start weight that day', data: points.map((e) => e.startKg), color: chartTheme.muted, dashed: true, stepped: true },
        ]"
        :summary="summary" :y-format="(v) => `${v} kg`"
        :tooltip-label="(i, v) => `${['Weigh-in', '7-day average', 'Target that day', 'Start weight that day'][i]}: ${i > 1 ? goalText(v) : text(v)}`"
      />
    </ChartBlock>
    <p v-if="unknownNote" class="mt-2 text-xs text-ink-muted">{{ unknownNote }}</p>
    <div v-if="points.length" class="mt-6 grid gap-4 lg:grid-cols-2">
      <div class="min-w-0"><h4 class="mb-2 text-xs font-medium text-ink-muted">Weekly averages in this period</h4><MetricTable caption="Weekly average weight in this period" now-label="Average" before-label="Weigh-ins" :metrics="weeks" /></div>
      <div class="min-w-0"><h4 class="mb-2 text-xs font-medium text-ink-muted">Monthly averages in this period</h4><MetricTable caption="Monthly average weight in this period" now-label="Average" before-label="Weigh-ins" :metrics="months" /></div>
    </div>

    <h3 class="mt-6 text-xs font-medium text-ink-muted">All time, with today’s goals (not the selected period)</h3>
    <dl class="mt-2 grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
      <MiniStat label="Start weight" :value="kg(overall.startKg)" />
      <MiniStat label="Latest" :value="text(overall.currentKg)" :hint="all.length ? dayLabel(all.at(-1)!.date) : 'No weigh-ins yet'" />
      <MiniStat label="Change since the start" :value="overall.gainedKg === null ? '—' : signed(overall.gainedKg, kg)" />
      <MiniStat label="Current target" :value="kg(overall.targetKg)" />
    </dl>
    <p class="mt-3 text-xs text-ink-muted">Last two weeks: {{ plateauText }}</p>
  </BaseCard>
</template>
