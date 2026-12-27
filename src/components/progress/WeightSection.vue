<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import LineChart from '@/components/common/LineChart.vue'
import type { AnalyticsSource, DateRange } from '@/services/analytics'
import { checkPlateau, monthlyAverages, rollingAverage, sortEntries, weeklyAverages, weightProgress } from '@/services/weight'
import { chartTheme } from '@/utils/chartTheme'
import ChartBlock from './ChartBlock.vue'
import { dayLabel, kg, shortDate, signed } from './format'
import MiniStat from './MiniStat.vue'

const props = defineProps<{ source: AnalyticsSource; range: DateRange }>()
const goals = computed(() => props.source.goalsOn(props.source.today).goals)
const all = computed(() => sortEntries(props.source.weights))
const shown = computed(() => all.value.filter((e) => e.date >= props.range.from && e.date <= props.range.to))
const p = computed(() => weightProgress(all.value, goals.value.startWeightKg, goals.value.targetWeightKg))
const plateau = computed(() => checkPlateau(all.value, props.source.today))
const week = computed(() => weeklyAverages(all.value).at(-1) ?? null)
const month = computed(() => monthlyAverages(all.value).at(-1) ?? null)
/** 7-day average on each weigh-in day; only where at least 2 weigh-ins make it one. */
const average = computed(() => shown.value.map((e) => { const r = rollingAverage(all.value, e.date); return r.entries >= 2 ? r.averageKg : null }))
const flat = (v: number) => shown.value.map(() => v)
const text = (v: number | null | undefined) => (v === null || v === undefined ? '—' : kg(v))
const plateauText = computed(() => {
  if (!plateau.value.enoughData) return 'Not enough weigh-ins yet to see a two-week trend (at least 2 in each week compared).'
  const change = (plateau.value.recentKg ?? 0) - (plateau.value.earlierKg ?? 0)
  return plateau.value.stalled ? `Your 7-day average hasn’t gone up in two weeks (${signed(change, kg)}).` : `Your 7-day average is ${signed(change, kg)} compared with two weeks ago.`
})
</script>

<template>
  <BaseCard title="Weight" description="Only your real weigh-ins. Days without one are left empty and nothing is predicted.">
    <dl class="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
      <MiniStat label="Start" :value="kg(p.startKg)" />
      <MiniStat label="Latest" :value="text(p.currentKg)" :hint="all.length ? dayLabel(all.at(-1)!.date) : 'No weigh-ins yet'" />
      <MiniStat label="Change so far" :value="p.gainedKg === null ? '—' : signed(p.gainedKg, kg)" />
      <MiniStat label="Target" :value="kg(p.targetKg)" :hint="p.remainingKg === null ? undefined : `${kg(Math.abs(p.remainingKg))} to go · ${p.percent}% there`" />
      <MiniStat label="Latest weekly average" :value="text(week?.averageKg)" :hint="week ? `Week of ${shortDate(week.start)}, ${week.entries} weigh-in(s)` : undefined" />
      <MiniStat label="Latest monthly average" :value="text(month?.averageKg)" :hint="month ? `${month.entries} weigh-in(s)` : undefined" />
    </dl>
    <p class="mt-3 text-xs text-ink-muted">{{ plateauText }}</p>
    <ChartBlock
      class="mt-6" title="Weigh-ins in this period"
      :legend="[{ label: 'Weigh-in', color: chartTheme.accent }, { label: '7-day average', color: chartTheme.tooltipTitle }, { label: 'Target', color: chartTheme.success }, { label: 'Start', dashed: true }]"
      :columns="['Date', 'Weight', '7-day average']" :rows="shown.map((e, i) => [dayLabel(e.date), kg(e.weightKg), text(average[i])])"
      :empty="shown.length ? undefined : 'No weigh-ins in this period.'"
    >
      <LineChart
        class="h-60" :labels="shown.map((e) => shortDate(e.date))"
        :series="[
          { label: 'Weigh-in', data: shown.map((e) => e.weightKg), color: chartTheme.accent },
          { label: '7-day average', data: average, color: chartTheme.tooltipTitle, points: false },
          { label: 'Target', data: flat(p.targetKg), color: chartTheme.success, points: false },
          { label: 'Start', data: flat(p.startKg), color: chartTheme.muted, dashed: true, points: false },
        ]"
        :summary="`${shown.length} weigh-ins. Latest ${text(p.currentKg)}, start ${kg(p.startKg)}, target ${kg(p.targetKg)}.`" :y-format="(v) => `${v} kg`"
        :tooltip-label="(i, v) => `${['Weigh-in', '7-day average', 'Target', 'Start'][i]}: ${text(v)}`"
      />
    </ChartBlock>
  </BaseCard>
</template>
