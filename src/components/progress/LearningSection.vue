<script setup lang="ts">
import { computed } from 'vue'
import BarChart from '@/components/common/BarChart.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import LineChart from '@/components/common/LineChart.vue'
import { monthlyBuckets, overdueTopics, streaks, weeklyBuckets, weekStart, type AnalyticsSource, type DayRecord, type PeriodSummary } from '@/services/analytics'
import { chartTheme } from '@/utils/chartTheme'
import { percent } from '@/utils/progress'
import ChartBlock from './ChartBlock.vue'
import { chartPoints, minutesText, shortDate, signed } from './format'
import MiniStat from './MiniStat.vue'

/** `days`: the chosen period. `all`: the challenge so far (weekly and roadmap views). */
const props = defineProps<{ source: AnalyticsSource; days: DayRecord[]; all: DayRecord[]; now: PeriodSummary; before: PeriodSummary | null }>()
const l = computed(() => props.now.learning)
const total = computed(() => props.source.topics.length)
const done = computed(() => props.source.topics.filter((t) => props.source.completedOn(t) !== null).length)
const overdue = computed(() => overdueTopics(props.source))
const streak = computed(() => streaks(props.all, (d) => d.studyMinutes > 0 || d.plannedStudyMinutes <= 0))
const hours = (m: number) => Math.round((m / 60) * 10) / 10

const daily = computed(() => {
  const { points, weekly } = chartPoints(props.days, weekStart)
  const sum = (days: DayRecord[], pick: (d: DayRecord) => number) => days.reduce((s, d) => s + pick(d), 0)
  return { weekly, labels: points.map((p) => p.label), titles: points.map((p) => p.title), actual: points.map((p) => sum(p.days, (d) => d.studyMinutes)), planned: points.map((p) => sum(p.days, (d) => d.plannedStudyMinutes)) }
})
const weeks = computed(() => weeklyBuckets(props.source, props.all))
const months = computed(() => monthlyBuckets(props.source, props.all))
/** Full weekly goal per week; the first and last week can be shorter. */
const weekGoal = computed(() => weeks.value.map((w) => props.all.filter((d) => d.date >= w.from && d.date <= w.to).at(-1)?.goals.weeklyGoalMinutes ?? 0))
const roadmap = computed(() => {
  let sum = props.source.topics.filter((t) => (props.source.completedOn(t) ?? '9999') < props.source.challenge.startDate).length
  return weeks.value.map((w) => (sum += w.summary.learning.topics))
})
const goalHint = computed(() => (l.value.goalKnown ? 'Your weekly goal, for these days' : 'Uses your first recorded goal for older days'))
</script>

<template>
  <BaseCard title="Learning" description="Only study time you logged or timed counts — never a topic’s estimated length.">
    <dl class="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
      <MiniStat label="Study time" :value="minutesText(l.minutes)" :hint="before ? `${signed(l.minutes - before.learning.minutes, minutesText)} vs before` : undefined" />
      <MiniStat label="Average per day" :value="minutesText(l.averageMinutes)" :hint="`Studied on ${l.daysStudied} of ${now.days} days`" />
      <MiniStat label="Goal" :value="l.goalMinutes ? `${percent(l.minutes, l.goalMinutes)}%` : '—'" :hint="`${minutesText(l.minutes)} of ${minutesText(l.goalMinutes)} · ${goalHint}`" />
      <MiniStat label="Planned time done" :value="l.plannedMinutes ? `${percent(l.minutes, l.plannedMinutes)}%` : '—'" :hint="`${minutesText(l.plannedMinutes)} planned · studied on ${l.plannedDaysStudied} of ${l.plannedDays} planned days`" />
      <MiniStat label="Topics in this period" :value="String(l.topics)" :hint="before ? `${signed(l.topics - before.learning.topics, String)} vs before` : undefined" />
      <MiniStat label="Roadmap" :value="`${percent(done, total)}%`" :hint="`${done} done, ${total - done} to go`" />
      <MiniStat label="Learning streak" :value="`${streak.current} days`" :hint="`Longest ${streak.longest}. Free days don’t break it`" />
      <MiniStat label="Most productive day" :value="l.bestWeekday?.name ?? '—'" :hint="l.bestWeekday ? `${minutesText(l.bestWeekday.averageMinutes)} on average` : 'No study time yet'" />
    </dl>
    <details v-if="overdue.length" class="mt-3 rounded-lg border border-line px-3 py-2 text-xs">
      <summary class="cursor-pointer text-ink">{{ overdue.length }} overdue topic{{ overdue.length === 1 ? '' : 's' }} <span class="text-ink-faint">— their roadmap week is over</span></summary>
      <ul class="mt-2 space-y-1 text-ink-muted"><li v-for="t in overdue" :key="t.id" class="break-words">{{ t.title }}</li></ul>
    </details>

    <div class="mt-6 grid gap-6 lg:grid-cols-2">
      <ChartBlock
        :title="daily.weekly ? 'Study time by week of this period' : 'Daily study time'" :legend="[{ label: 'Studied', color: chartTheme.accent }, { label: 'Planned', dashed: true }]"
        :columns="['When', 'Studied', 'Planned']" :rows="daily.labels.map((_, i) => [daily.titles[i]!, minutesText(daily.actual[i]!), minutesText(daily.planned[i]!)])"
        :empty="l.minutes ? undefined : 'No study time in this period.'"
      >
        <BarChart class="h-52" :labels="daily.labels" :series="[{ label: 'Studied', data: daily.actual.map(hours), color: chartTheme.accent }]" :target="{ label: 'Planned', data: daily.planned.map(hours) }" :summary="`Study time: ${minutesText(l.minutes)} in total.`" :y-format="(v) => `${v} h`" :tooltip-title="(i) => daily.titles[i] ?? ''" />
      </ChartBlock>
      <ChartBlock
        title="Weekly hours, whole challenge" :legend="[{ label: 'Studied', color: chartTheme.accent }, { label: 'Weekly goal', dashed: true }]"
        :columns="['Week of', 'Studied', 'Goal']" :rows="weeks.map((w, i) => [shortDate(w.from), minutesText(w.summary.learning.minutes), minutesText(weekGoal[i]!)])"
      >
        <BarChart class="h-52" :labels="weeks.map((w) => shortDate(w.from))" :series="[{ label: 'Studied', data: weeks.map((w) => hours(w.summary.learning.minutes)), color: chartTheme.accent }]" :target="{ label: 'Weekly goal', data: weekGoal.map(hours) }" :summary="`Hours studied in each of ${weeks.length} weeks, against the weekly goal.`" :y-format="(v) => `${v} h`" />
      </ChartBlock>
      <ChartBlock title="Topics completed per week" :columns="['Week of', 'Topics']" :rows="weeks.map((w) => [shortDate(w.from), String(w.summary.learning.topics)])" :empty="done ? undefined : 'No topics completed yet.'">
        <BarChart class="h-44" :labels="weeks.map((w) => shortDate(w.from))" :series="[{ label: 'Topics', data: weeks.map((w) => w.summary.learning.topics), color: chartTheme.accent }]" :summary="`Topics completed each week. ${done} in total.`" :y-step="1" />
        <p class="mt-2 text-xs text-ink-muted">By month: {{ months.map((m) => `${new Date(`${m.from}T00:00:00`).toLocaleDateString('en-IN', { month: 'short' })} ${m.summary.learning.topics}`).join(' · ') }}</p>
      </ChartBlock>
      <ChartBlock title="Roadmap progress" :columns="['Week of', 'Topics done so far']" :rows="weeks.map((w, i) => [shortDate(w.from), `${roadmap[i]} of ${total}`])" :empty="done ? undefined : 'No topics completed yet.'">
        <LineChart class="h-44" :labels="weeks.map((w) => shortDate(w.from))" :series="[{ label: 'Topics done', data: roadmap, color: chartTheme.accent }]" :summary="`${done} of ${total} topics done.`" />
      </ChartBlock>
    </div>
  </BaseCard>
</template>
