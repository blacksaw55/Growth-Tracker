<script setup lang="ts">
import { storeToRefs } from 'pinia'
import BaseCard from '@/components/common/BaseCard.vue'
import ProgressBar from '@/components/common/ProgressBar.vue'
import { useLearningStore } from '@/stores/learning'
import { usePreferencesStore } from '@/stores/preferences'

/** Four-month roadmap with month, week and overall progress. Selecting a month/week filters the planner. */
defineProps<{ selectedMonth: number | 'all'; selectedWeek: number | 'all' }>()
const emit = defineEmits<{ select: [month: number, week: number | 'all'] }>()

const { monthSummaries, overallProgress, currentMonth, currentWeek } = storeToRefs(useLearningStore())
const { challenge } = storeToRefs(usePreferencesStore())
</script>

<template>
  <BaseCard title="120-day roadmap" :description="`Day ${challenge.currentDay} of ${challenge.totalDays}`">
    <div class="mb-5">
      <div class="mb-1.5 flex items-baseline justify-between text-xs">
        <span class="text-ink-muted">Overall completion</span>
        <span class="tabular-nums text-ink-faint">
          <span class="text-ink">{{ overallProgress.percent }}%</span> · {{ overallProgress.completed }}/{{ overallProgress.total }} topics
        </span>
      </div>
      <ProgressBar size="md" :value="overallProgress.percent" label="Overall roadmap completion" />
    </div>

    <ol class="space-y-2">
      <li v-for="month in monthSummaries" :key="month.number">
        <div
          class="rounded-lg border p-3 transition-colors"
          :class="selectedMonth === month.number ? 'border-line-strong bg-surface-2/60' : 'border-line hover:border-line-strong'"
        >
          <button
            type="button"
            class="flex w-full items-center gap-3 text-left"
            :aria-pressed="selectedMonth === month.number && selectedWeek === 'all'"
            @click="emit('select', month.number, 'all')"
          >
            <span
              class="flex size-7 shrink-0 items-center justify-center rounded-md border text-xs font-semibold tabular-nums"
              :class="
                month.progress.percent === 100
                  ? 'border-success/30 bg-success/10 text-success'
                  : month.number === currentMonth
                    ? 'border-accent/40 bg-accent/10 text-accent'
                    : 'border-line bg-surface-2 text-ink-faint'
              "
            >
              {{ month.number }}
            </span>
            <span class="min-w-0 flex-1">
              <span class="flex items-baseline justify-between gap-2">
                <span class="truncate text-sm font-medium text-ink">{{ month.title }}</span>
                <span class="shrink-0 text-xs tabular-nums text-ink-faint">{{ month.progress.completed }}/{{ month.progress.total }}</span>
              </span>
              <ProgressBar class="mt-1.5" :value="month.progress.percent" :label="`Month ${month.number} progress`" />
            </span>
          </button>

          <div class="mt-3 grid grid-cols-4 gap-1.5 pl-10">
            <button
              v-for="week in month.weeks"
              :key="week.week"
              type="button"
              class="rounded-md border px-1.5 py-1.5 text-left transition-colors"
              :class="[
                selectedMonth === month.number && selectedWeek === week.week
                  ? 'border-accent/50 bg-accent/10'
                  : 'border-line hover:border-line-strong hover:bg-surface-2',
              ]"
              :aria-label="`Month ${month.number} week ${week.week}: ${week.progress.completed} of ${week.progress.total} done`"
              :aria-pressed="selectedMonth === month.number && selectedWeek === week.week"
              @click="emit('select', month.number, week.week)"
            >
              <span class="flex items-center justify-between text-[10px] tabular-nums">
                <span :class="month.number === currentMonth && week.week === currentWeek ? 'font-semibold text-accent' : 'text-ink-muted'">
                  W{{ week.week }}
                </span>
                <span class="text-ink-faint">{{ week.progress.completed }}/{{ week.progress.total }}</span>
              </span>
              <ProgressBar class="mt-1" :value="week.progress.percent" :label="`Week ${week.week} progress`" :tone="week.progress.percent === 100 ? 'success' : 'accent'" />
            </button>
          </div>
        </div>
      </li>
    </ol>
  </BaseCard>
</template>
