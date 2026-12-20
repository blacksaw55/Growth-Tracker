<script setup lang="ts">
import { BookOpenCheck, Flame, GraduationCap, Hourglass, Route } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import StatCard from '@/components/common/StatCard.vue'
import { useLearningStore } from '@/stores/learning'
import { usePreferencesStore } from '@/stores/preferences'
import { formatDuration, formatHours, percent } from '@/utils/progress'

const learning = useLearningStore()
const {
  currentMonth,
  currentWeek,
  currentMonthInfo,
  monthSummaries,
  overallProgress,
  completedTopics,
  pendingTopics,
  totalStudySeconds,
  todayStudySeconds,
  weekStudySeconds,
  weeklyCapacityMinutes,
  streak,
} = storeToRefs(learning)
const { challenge } = storeToRefs(usePreferencesStore())

const monthProgress = computed(() => monthSummaries.value[currentMonth.value - 1]?.progress.percent ?? 0)
</script>

<template>
  <section aria-label="Learning overview" class="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
    <StatCard
      label="Current month"
      :value="`Month ${currentMonth}`"
      :suffix="`· Week ${currentWeek}`"
      :hint="currentMonthInfo.title"
      :icon="GraduationCap"
      :progress="monthProgress"
    />
    <StatCard
      label="Roadmap completion"
      :value="`${overallProgress.percent}%`"
      :hint="`Day ${challenge.currentDay} of ${challenge.totalDays}`"
      :icon="Route"
      :progress="overallProgress.percent"
    />
    <StatCard
      label="Topics"
      :value="String(completedTopics.length)"
      suffix="completed"
      :hint="`${pendingTopics.length} pending`"
      :icon="BookOpenCheck"
      :progress="overallProgress.percent"
      tone="success"
    />
    <StatCard
      label="Learning hours"
      :value="formatHours(totalStudySeconds)"
      suffix="total"
      :hint="`Today ${formatDuration(todayStudySeconds)} · week ${formatDuration(weekStudySeconds)}`"
      :icon="Hourglass"
      :progress="percent(weekStudySeconds, weeklyCapacityMinutes * 60)"
    />
    <StatCard
      label="Learning streak"
      :value="String(streak.current)"
      :suffix="streak.current === 1 ? 'day' : 'days'"
      :hint="streak.best > 0 ? `Best: ${streak.best} ${streak.best === 1 ? 'day' : 'days'}` : 'Study today to start a streak'"
      :icon="Flame"
    />
  </section>
</template>
