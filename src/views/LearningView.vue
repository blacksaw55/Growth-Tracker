<script setup lang="ts">
import { Plus, SearchX } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import CollapsibleSection from '@/components/common/CollapsibleSection.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import PreviewModeBadge from '@/components/common/PreviewModeBadge.vue'
import LearningFilters from '@/components/learning/LearningFilters.vue'
import LearningOverview from '@/components/learning/LearningOverview.vue'
import LearningProgressChart from '@/components/learning/LearningProgressChart.vue'
import RoadmapTimeline from '@/components/learning/RoadmapTimeline.vue'
import StudyScheduleCard from '@/components/learning/StudyScheduleCard.vue'
import StudyTimer from '@/components/learning/StudyTimer.vue'
import TodayLearningCard from '@/components/learning/TodayLearningCard.vue'
import TopicFormDialog from '@/components/learning/TopicFormDialog.vue'
import WeeklyLearningCard from '@/components/learning/WeeklyLearningCard.vue'
import { useLearningStore } from '@/stores/learning'
import { usePreferencesStore } from '@/stores/preferences'
import type { LearningFilters as Filters, LearningTopic } from '@/types/learning'
import { formatDayMonth, parseISODate } from '@/utils/date'
import { formatDuration, formatMinutes } from '@/utils/progress'

const learning = useLearningStore()
const {
  months,
  monthSummaries,
  currentMonth,
  currentWeek,
  currentMonthInfo,
  inBuffer,
  weeklyCapacityMinutes,
  overallProgress,
  weekStudySeconds,
  weeklyGoal,
} = storeToRefs(learning)
const { challenge } = storeToRefs(usePreferencesStore())

/** Default view: just the current roadmap week (everything during the buffer days). */
const filters = ref<Filters>(
  inBuffer.value ? { month: 'all', week: 'all', status: 'all' } : { month: currentMonth.value, week: currentWeek.value, status: 'all' },
)
const filtered = computed(() => learning.filterTopics(filters.value))

/** Filtered topics grouped by month → week, in roadmap order. */
const groups = computed(() => {
  const map = new Map<string, { month: number; week: number; topics: LearningTopic[] }>()
  for (const topic of filtered.value) {
    const key = `${topic.month}-${topic.week}`
    const group = map.get(key) ?? { month: topic.month, week: topic.week, topics: [] }
    group.topics.push(topic)
    map.set(key, group)
  }
  return [...map.values()].map((g) => {
    const summary = monthSummaries.value[g.month - 1]
    const week = summary?.weeks[g.week - 1]
    return {
      ...g,
      monthTitle: summary?.title ?? '',
      progress: week?.progress ?? { completed: 0, total: 0, percent: 0 },
      plannedMinutes: week?.plannedMinutes ?? 0,
      dateRange: weekRange(g.month, g.week),
    }
  })
})

function weekRange(month: number, week: number): string {
  const { start, end } = learning.weekDateRange(month, week)
  return `${formatDayMonth(parseISODate(start))} – ${formatDayMonth(parseISODate(end))}`
}

const plannerSummary = computed(() => {
  const { month, week, status } = filters.value
  const scope = month === 'all' ? 'All months' : week === 'all' ? `Month ${month}` : `Month ${month} · Week ${week}`
  const done = filtered.value.filter((t) => t.completedAt).length
  return `${scope}${status === 'all' ? '' : ` · ${status.replace('_', ' ')}`} · ${done}/${filtered.value.length} done`
})
const pageEyebrow = computed(() => {
  if (challenge.value.phase === 'not-started') return 'Challenge not started'
  const day = `Day ${challenge.value.currentDay} of ${challenge.value.totalDays}`
  return inBuffer.value ? `${day} · Buffer days` : `${day} · Month ${currentMonth.value} · Week ${currentWeek.value}`
})

function selectFromRoadmap(month: number, week: number | 'all'): void {
  filters.value = { ...filters.value, month, week }
  document.getElementById('learning-planner')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

// Add / edit dialog
const dialogOpen = ref(false)
const editingTopic = ref<LearningTopic | null>(null)
function openAdd(): void {
  editingTopic.value = null
  dialogOpen.value = true
}
function openEdit(topic: LearningTopic): void {
  editingTopic.value = topic
  dialogOpen.value = true
}
const defaultMonth = computed(() => (filters.value.month === 'all' ? currentMonth.value : filters.value.month))
const defaultWeek = computed(() => (filters.value.week === 'all' ? currentWeek.value : filters.value.week))
</script>

<template>
  <!-- Phones: today's task → timer → compact overview → collapsible sections. Desktop keeps the Stage 2 order. -->
  <div class="flex flex-col gap-5 lg:gap-8">
    <PageHeader :eyebrow="pageEyebrow" title="Learning" :description="`${currentMonthInfo.title} — ${currentMonthInfo.summary}`">
      <PreviewModeBadge />
      <AppButton variant="primary" @click="openAdd"><Plus /> Add topic</AppButton>
    </PageHeader>

    <LearningOverview class="order-2 lg:order-none" />

    <div class="order-1 grid grid-cols-1 gap-4 lg:order-none lg:grid-cols-3 lg:gap-6">
      <TodayLearningCard context="learning" class="lg:col-span-2" />
      <StudyTimer />
    </div>

    <div class="order-4 grid grid-cols-1 gap-5 lg:order-none lg:grid-cols-5 lg:gap-6">
      <CollapsibleSection
        class="lg:col-span-2"
        title="Roadmap"
        :summary="`${overallProgress.completed}/${overallProgress.total} topics completed · day ${challenge.currentDay} of ${challenge.totalDays} elapsed`"
        storage-key="roadmap"
      >
        <RoadmapTimeline :selected-month="filters.month" :selected-week="filters.week" @select="selectFromRoadmap" />
      </CollapsibleSection>
      <CollapsibleSection
        class="lg:col-span-3"
        title="Analytics"
        :summary="`This week ${formatDuration(weekStudySeconds)} of ${formatMinutes(weeklyGoal.goalMinutes)} goal`"
        storage-key="analytics"
      >
        <LearningProgressChart />
      </CollapsibleSection>
    </div>

    <CollapsibleSection
      id="learning-planner"
      class="order-3 scroll-mt-20 lg:order-none"
      title="Weekly planner"
      :summary="plannerSummary"
      storage-key="planner"
      open-on-mobile
    >
      <div class="space-y-4">
        <LearningFilters v-model="filters" :months="months" :result-count="filtered.length" />

        <div v-if="groups.length" class="space-y-4">
          <WeeklyLearningCard
            v-for="group in groups"
            :key="`${group.month}-${group.week}`"
            :month="group.month"
            :month-title="group.monthTitle"
            :week="group.week"
            :topics="group.topics"
            :progress="group.progress"
            :planned-minutes="group.plannedMinutes"
            :capacity-minutes="weeklyCapacityMinutes"
            :is-current="!inBuffer && group.month === currentMonth && group.week === currentWeek"
            :date-range="group.dateRange"
            @edit="openEdit"
          />
        </div>
        <EmptyState
          v-else
          :icon="SearchX"
          title="No topics match these filters"
          :description="filters.status === 'completed' ? 'Nothing is completed here yet — finished topics will show up in this view.' : 'Try another month, week or status.'"
        >
          <AppButton size="sm" @click="filters = { month: 'all', week: 'all', status: 'all' }">Clear filters</AppButton>
          <AppButton size="sm" variant="ghost" @click="openAdd"><Plus /> Add topic</AppButton>
        </EmptyState>
      </div>
    </CollapsibleSection>

    <CollapsibleSection
      class="order-5 lg:order-none"
      title="Study schedule"
      :summary="`${formatMinutes(weeklyCapacityMinutes)} of study slots per week`"
      storage-key="schedule"
    >
      <StudyScheduleCard />
    </CollapsibleSection>

    <TopicFormDialog
      :open="dialogOpen"
      :topic="editingTopic"
      :default-month="defaultMonth"
      :default-week="defaultWeek"
      @close="dialogOpen = false"
    />
  </div>
</template>
