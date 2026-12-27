<script setup lang="ts">
import { CalendarCheck, CalendarDays, Flame, Trophy } from '@lucide/vue'
import { computed, defineAsyncComponent, nextTick, useId, useTemplateRef, watch } from 'vue'
import type { Component } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import StatCard from '@/components/common/StatCard.vue'
import ConsistencyCalendar from '@/components/progress/ConsistencyCalendar.vue'
import FitnessSection from '@/components/progress/FitnessSection.vue'
import { comparison, shortDate } from '@/components/progress/format'
import LearningSection from '@/components/progress/LearningSection.vue'
import MetricTable from '@/components/progress/MetricTable.vue'
import NutritionSection from '@/components/progress/NutritionSection.vue'
import PeriodReports from '@/components/progress/PeriodReports.vue'
import WeightSection from '@/components/progress/WeightSection.vue'
import InsightsCard from '@/components/progress/journey/InsightsCard.vue'
import SegmentedControl from '@/components/progress/journey/SegmentedControl.vue'
import { useJourneyContext } from '@/composables/useJourneyContext'
import { PRESETS, SECTIONS, useProgressRoute, VIEWS } from '@/composables/useProgressRoute'
import { bestWeek, challengeRange, resolveRange, STREAK_PERCENT, streaks, summarizePeriod, weeklyBuckets } from '@/services/analytics'
import { usePreferencesStore } from '@/stores/preferences'

// Loaded when first opened (and stored for offline use like every other page).
const lazy = (load: () => Promise<{ default: Component }>) => defineAsyncComponent(load)
const MeasurementsPanel = lazy(() => import('@/components/progress/journey/MeasurementsPanel.vue'))
const PhotosPanel = lazy(() => import('@/components/progress/journey/PhotosPanel.vue'))
const PhotoCompare = lazy(() => import('@/components/progress/journey/PhotoCompare.vue'))
const MilestonesPanel = lazy(() => import('@/components/progress/journey/MilestonesPanel.vue'))
const GoalsPanel = lazy(() => import('@/components/progress/journey/GoalsPanel.vue'))
const AchievementsPanel = lazy(() => import('@/components/progress/journey/AchievementsPanel.vue'))
const TransformationPanel = lazy(() => import('@/components/progress/journey/TransformationPanel.vue'))
const FinalReview = lazy(() => import('@/components/progress/journey/FinalReview.vue'))
const ReflectionsPanel = lazy(() => import('@/components/progress/journey/ReflectionsPanel.vue'))
const ReportBuilder = lazy(() => import('@/components/progress/journey/ReportBuilder.vue'))

const { source, days, pbEvents, ctx } = useJourneyContext()
const preferences = usePreferencesStore()

const { state, go } = useProgressRoute()
const from = computed(() => state.value.from || source.value.challenge.startDate)
const to = computed(() => state.value.to || source.value.today)
// Keep the custom dates in order.
const setFrom = (v: string) => v && go({ from: v, to: v > to.value ? v : to.value })
const setTo = (v: string) => v && go({ to: v, from: v < from.value ? v : from.value })
const fromId = useId()
const toId = useId()
const onDate = (set: (v: string) => unknown) => (e: Event) => set((e.target as HTMLInputElement).value)
const section = computed(() => state.value.section)
const view = computed({ get: () => state.value.view, set: (v: string) => go({ view: v }) })
/** Sections that look at a period you choose. */
const ranged = computed(() => ['overview', 'learning', 'fitness', 'nutrition'].includes(section.value) || (section.value === 'body' && ['weight', 'measurements'].includes(view.value)))
function onTabKey(event: KeyboardEvent, i: number): void {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? SECTIONS.length - 1 : step === undefined ? -1 : (i + step + SECTIONS.length) % SECTIONS.length
  if (next < 0) return
  event.preventDefault()
  go({ section: SECTIONS[next]!.id })
  document.getElementById(`progress-tab-${SECTIONS[next]!.id}`)?.focus()
}
// On a phone the tabs scroll sideways: keep the open one in sight.
const strip = useTemplateRef<HTMLElement>('strip')
watch([section, strip], async () => {
  await nextTick()
  const el = strip.value
  const tab = document.getElementById(`progress-tab-${section.value}`)
  if (el && tab) el.scrollLeft = tab.offsetLeft - (el.clientWidth - tab.clientWidth) / 2
}, { immediate: true })

const range = computed(() => resolveRange(state.value.range, source.value, { from: from.value, to: to.value }))
const inRange = computed(() => (range.value.counted ? days.value.filter((d) => d.date >= range.value.from && d.date <= range.value.to) : []))
const now = computed(() => summarizePeriod(source.value, days.value, range.value, pbEvents.value))
const before = computed(() => (range.value.previous ? summarizePeriod(source.value, days.value, range.value.previous, pbEvents.value) : null))
const rangeNote = computed(() => {
  const r = range.value
  if (!r.counted) return r.from > source.value.today ? 'These dates are still ahead.' : 'These dates are before your challenge started.'
  const parts = [`${shortDate(r.counted.from)} – ${shortDate(r.counted.to)}, ${r.countedDays} day${r.countedDays === 1 ? '' : 's'}`]
  if (r.inProgress) parts.push('still in progress — today counts only for what you’ve already done')
  if (r.startsBeforeChallenge) parts.push('days before your challenge started are left out')
  return `${parts.join('; ')}.`
})

const overall = computed(() => summarizePeriod(source.value, days.value, challengeRange(source.value), pbEvents.value))
const streak = computed(() => streaks(days.value))
const best = computed(() => bestWeek(weeklyBuckets(source.value, days.value)))
const challenge = computed(() => preferences.challenge)
const elapsed = computed(() => preferences.challengeProgress)
/** Whole days behind you; today is still running. */
const completedDays = computed(() => (challenge.value.phase === 'finished' ? challenge.value.totalDays : Math.max(0, challenge.value.elapsedDays - 1)))
</script>

<template>
  <div class="space-y-6 lg:space-y-8">
    <PageHeader title="Progress" :description="`${shortDate(challenge.startDate)} – ${shortDate(challenge.endDate)}, worked out from what you recorded.`" />

    <div class="sticky top-14 z-10 -mx-4 border-b border-line bg-canvas/90 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0">
      <div ref="strip" class="relative flex gap-1 overflow-x-auto rounded-lg border border-line bg-surface p-1 [scrollbar-width:none]" role="tablist" aria-label="Progress sections">
        <button
          v-for="(s, i) in SECTIONS" :id="`progress-tab-${s.id}`" :key="s.id" type="button" role="tab" :aria-selected="section === s.id" aria-controls="progress-panel" :tabindex="section === s.id ? 0 : -1"
          class="flex h-10 shrink-0 items-center justify-center rounded-md px-3 text-sm font-medium transition-colors lg:flex-1" :class="section === s.id ? 'bg-surface-3 text-ink' : 'text-ink-muted hover:text-ink'"
          @click="go({ section: s.id })" @keydown="onTabKey($event, i)"
        >{{ s.label }}</button>
      </div>
    </div>

    <div id="progress-panel" role="tabpanel" :aria-labelledby="`progress-tab-${section}`" class="space-y-6 lg:space-y-8">
      <SegmentedControl v-if="section === 'body' || section === 'milestones'" v-model="view" :options="VIEWS[section]" label="Show" />

      <section v-if="section === 'overview'" aria-label="Challenge overview" class="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Time elapsed" :value="challenge.phase === 'not-started' ? 'Not started' : `Day ${challenge.currentDay}`" :suffix="`of ${challenge.totalDays}`" :hint="`${completedDays} days completed, ${elapsed.daysRemaining} remaining. This is time, not results.`" :icon="CalendarDays" :progress="elapsed.percent" />
        <StatCard label="Routine completed" :value="overall.routinePercent === null ? '—' : `${overall.routinePercent}%`" :hint="`Average over ${overall.recordedDays} recorded days`" :icon="CalendarCheck" :progress="overall.routinePercent ?? 0" tone="success" />
        <StatCard label="Consistency streak" :value="String(streak.current)" suffix="days" :hint="`Longest ${streak.longest}. A day counts from ${STREAK_PERCENT}% of its routine; today never breaks it.`" :icon="Flame" />
        <StatCard label="Best week" :value="best ? `${best.summary.routinePercent}%` : '—'" :hint="best ? `Week of ${shortDate(best.from)}` : 'Needs a week with 3 recorded days'" :icon="Trophy" />
      </section>
      <ConsistencyCalendar v-if="section === 'overview'" :source="source" :days="days" />

      <BaseCard v-if="ranged" title="Period" description="Choose the days for everything below.">
        <div class="flex flex-wrap gap-1.5" role="group" aria-label="Date range">
          <button
            v-for="p in PRESETS" :key="p.id" type="button" :aria-pressed="state.range === p.id" class="min-h-9 rounded-lg border px-3 text-xs font-medium transition-colors"
            :class="state.range === p.id ? 'border-accent/50 bg-accent/15 text-ink' : 'border-line text-ink-muted hover:border-line-strong hover:text-ink'" @click="go({ range: p.id })"
          >{{ p.label }}</button>
        </div>
        <div v-if="state.range === 'custom'" class="mt-3 grid max-w-md grid-cols-1 gap-3 min-[400px]:grid-cols-2">
          <div><label :for="fromId" class="mb-1 block text-xs text-ink-muted">From</label><input :id="fromId" :value="from" type="date" class="field-input" :min="source.challenge.startDate" :max="source.today" @change="onDate(setFrom)($event)" /></div>
          <div><label :for="toId" class="mb-1 block text-xs text-ink-muted">To</label><input :id="toId" :value="to" type="date" class="field-input" :min="source.challenge.startDate" :max="source.today" @change="onDate(setTo)($event)" /></div>
        </div>
        <p class="mt-3 text-xs text-ink-muted" role="status">{{ rangeNote }}</p>
        <template v-if="section === 'overview' && range.counted">
          <MetricTable class="mt-4" caption="This period compared with the one before" now-label="This period" :before-label="before ? 'Before' : null" :metrics="comparison(now, before)" />
          <p v-if="range.previous" class="mt-2 text-[11px] text-ink-faint">Before = {{ shortDate(range.previous.from) }} – {{ shortDate(range.previous.to) }}, from the start of the challenge.</p>
        </template>
      </BaseCard>

      <template v-if="range.counted">
        <InsightsCard v-if="section === 'overview'" :ctx="ctx" :range="range.counted" :previous="range.previous" />
        <LearningSection v-if="section === 'learning'" :source="source" :days="inRange" :all="days" :now="now" :before="before" />
        <FitnessSection v-if="section === 'fitness'" :source="source" :all="days" :now="now" :before="before" />
        <NutritionSection v-if="section === 'nutrition'" :days="inRange" :now="now" :before="before" />
        <InsightsCard v-if="section === 'learning' || section === 'fitness' || section === 'nutrition'" :key="section" :ctx="ctx" :range="range.counted" :previous="range.previous" :only="[section]" />
        <WeightSection v-if="section === 'body' && view === 'weight'" :source="source" :range="range.counted" />
      </template>

      <template v-if="section === 'body'">
        <MeasurementsPanel v-if="view === 'measurements'" :ctx="ctx" :range="range.counted" />
        <PhotosPanel v-else-if="view === 'photos'" :ctx="ctx" />
        <PhotoCompare v-else-if="view === 'compare'" :ctx="ctx" />
      </template>
      <template v-else-if="section === 'milestones'">
        <MilestonesPanel v-if="view === 'timeline'" :ctx="ctx" />
        <GoalsPanel v-else-if="view === 'goals'" :ctx="ctx" />
        <AchievementsPanel v-else-if="view === 'achievements'" :ctx="ctx" />
        <TransformationPanel v-else-if="view === 'transformation'" :ctx="ctx" />
        <FinalReview v-else :ctx="ctx" />
      </template>
      <ReflectionsPanel v-else-if="section === 'reflections'" :ctx="ctx" />
      <template v-else-if="section === 'reports'">
        <ReportBuilder :ctx="ctx" />
        <PeriodReports :source="source" :days="days" />
      </template>
    </div>
  </div>
</template>
