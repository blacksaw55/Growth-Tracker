<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import AppButton from '@/components/common/AppButton.vue'
import { periodOf, type JourneyContext } from '@/services/journey/context'
import { MILESTONE_QUESTIONS, VIEW_LABELS } from '@/services/journey/fields'
import { goalsAchievedBy } from '@/services/journey/goals'
import { milestoneRange, type Milestone } from '@/services/journey/milestones'
import { photoNearDay } from '@/services/journey/photos'
import { comparisonRange, rateComparison, type CompareWith } from '@/services/journey/reports'
import { diffInDays } from '@/utils/date'
import { kg, minutesText, shortDate } from '../format'
import MetricTable from '../MetricTable.vue'
import MiniStat from '../MiniStat.vue'
import PhotoImage from './PhotoImage.vue'
import ReviewAnswers from './ReviewAnswers.vue'
import SegmentedControl from './SegmentedControl.vue'

const props = defineProps<{ ctx: JourneyContext; milestone: Milestone }>()
const range = computed(() => milestoneRange(props.ctx, props.milestone.day))
const now = computed(() => periodOf(props.ctx, range.value))
const compare = ref<CompareWith>('milestone')
const options = computed(() => ([{ id: 'milestone', label: 'Previous milestone' }, { id: 'baseline', label: 'First 7 days' }] as { id: CompareWith; label: string }[]).filter((o) => comparisonRange(props.ctx, { kind: 'milestone', day: props.milestone.day, range: range.value, compare: o.id })))
const against = computed(() => {
  const id = options.value.some((o) => o.id === compare.value) ? compare.value : options.value[0]?.id
  return id ? comparisonRange(props.ctx, { kind: 'milestone', day: props.milestone.day, range: range.value, compare: id }) : null
})
const metrics = computed(() => (against.value ? rateComparison(now.value, periodOf(props.ctx, against.value.range)).map(([label, a, b, change]) => ({ label: label!, now: a!, before: b, change: change === '—' ? undefined : change })) : []))
const reached = computed(() => goalsAchievedBy(props.ctx, props.milestone.date))
const pictures = computed(() => (['front', 'side', 'back', 'custom'] as const).flatMap((v) => photoNearDay(props.ctx.journey.photos.filter((p) => p.view === v), props.ctx.source.challenge.startDate, props.milestone.day, 3) ?? []))
const showPhotos = ref(false)
const days = computed(() => diffInDays(range.value.from, range.value.to) + 1)
const share = (g: { met: number; of: number }) => (g.of ? `${g.met} of ${g.of}` : '—')
</script>

<template>
  <div class="space-y-5">
    <p class="text-xs text-ink-muted">{{ shortDate(range.from) }}<template v-if="days > 1"> – {{ shortDate(range.to) }}</template>: {{ now.recordedDays }} of {{ days }} day{{ days === 1 ? '' : 's' }} with records.</p>
    <dl class="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
      <MiniStat label="Daily routine" :value="now.routinePercent === null ? '—' : `${now.routinePercent}%`" />
      <MiniStat label="Study" :value="minutesText(now.learning.minutes)" :hint="`${now.learning.topics} topics`" />
      <MiniStat label="Workouts" :value="now.fitness.planned ? `${now.fitness.completed} of ${now.fitness.planned}` : String(now.fitness.workouts)" hint="planned ones done" />
      <MiniStat label="Weight" :value="now.weight.lastKg === null ? '—' : kg(now.weight.lastKg)" :hint="now.weight.lastKg === null ? 'No weigh-in in these days' : 'last weigh-in'" />
      <MiniStat label="Protein target days" :value="share(now.nutrition.protein)" />
      <MiniStat label="Water target days" :value="share(now.nutrition.water)" />
      <MiniStat label="Planned meals eaten" :value="now.nutrition.mealPercent === null ? '—' : `${now.nutrition.mealPercent}%`" />
      <MiniStat label="Goals reached so far" :value="String(reached.length)" :hint="reached.slice(0, 2).join(', ') || undefined" />
    </dl>
    <div v-if="against">
      <SegmentedControl v-if="options.length > 1" v-model="compare" :options="options" label="Compare with" class="mb-3" />
      <MetricTable caption="Compared with an earlier period" now-label="These days" :before-label="against.label" :metrics="metrics" />
      <p class="mt-2 text-[11px] text-ink-faint">{{ against.label }} = {{ shortDate(against.range.from) }} – {{ shortDate(against.range.to) }}. Averages and shares, because the periods have different lengths.</p>
    </div>
    <div>
      <div class="flex flex-wrap items-center gap-2">
        <AppButton v-if="pictures.length" size="sm" @click="showPhotos = !showPhotos">{{ showPhotos ? 'Hide photos' : `Show ${pictures.length} photo${pictures.length === 1 ? '' : 's'}` }}</AppButton>
        <RouterLink :to="{ path: '/progress', query: { section: 'body', view: 'photos' } }" class="text-xs text-accent hover:underline">{{ pictures.length ? 'All photos' : 'Add a photo for this milestone (optional)' }}</RouterLink>
      </div>
      <ul v-if="showPhotos" class="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
        <li v-for="p in pictures" :key="p.id"><div class="aspect-3/4 overflow-hidden rounded-lg border border-line"><PhotoImage :photo="p" thumb :alt="`${VIEW_LABELS[p.view]} view, ${shortDate(p.date)}`" /></div><p class="mt-1 text-[11px] text-ink-faint">{{ p.view === 'custom' ? p.label : VIEW_LABELS[p.view] }}, {{ shortDate(p.date) }}</p></li>
      </ul>
    </div>
    <ReviewAnswers :id="milestone.id" :ctx="ctx" kind="milestone" :day="milestone.day" :to="milestone.date" :questions="MILESTONE_QUESTIONS" />
  </div>
</template>
