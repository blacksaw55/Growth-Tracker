<script setup lang="ts">
import { Plus, SearchX } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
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
import type { LearningFilters as Filters, LearningTopic } from '@/types/learning'

const learning = useLearningStore()
const { months, monthSummaries, currentMonth, currentWeek, currentMonthInfo, weeklyCapacityMinutes } = storeToRefs(learning)

const filters = ref<Filters>({ month: currentMonth.value, week: 'all', status: 'all' })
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
    }
  })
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
  <div class="space-y-6 lg:space-y-8">
    <PageHeader
      :eyebrow="`Month ${currentMonth} · Week ${currentWeek}`"
      title="Learning"
      :description="`${currentMonthInfo.title} — ${currentMonthInfo.summary}`"
    >
      <PreviewModeBadge />
      <AppButton variant="primary" @click="openAdd"><Plus /> Add topic</AppButton>
    </PageHeader>

    <LearningOverview />

    <div class="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-6">
      <TodayLearningCard context="learning" class="lg:col-span-2" />
      <StudyTimer />
    </div>

    <div class="grid grid-cols-1 gap-4 lg:grid-cols-5 lg:gap-6">
      <RoadmapTimeline
        class="lg:col-span-2"
        :selected-month="filters.month"
        :selected-week="filters.week"
        @select="selectFromRoadmap"
      />
      <LearningProgressChart class="lg:col-span-3" />
    </div>

    <section id="learning-planner" aria-labelledby="planner-heading" class="scroll-mt-20 space-y-4">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="planner-heading" class="text-base font-semibold text-ink">Weekly planner</h2>
          <p class="mt-0.5 text-sm text-ink-muted">Expand a topic to add notes, log time, edit or delete it.</p>
        </div>
      </div>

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
          :is-current="group.month === currentMonth && group.week === currentWeek"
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
    </section>

    <StudyScheduleCard />

    <TopicFormDialog
      :open="dialogOpen"
      :topic="editingTopic"
      :default-month="defaultMonth"
      :default-week="defaultWeek"
      @close="dialogOpen = false"
    />
  </div>
</template>
