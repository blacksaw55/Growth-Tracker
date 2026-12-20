<script setup lang="ts">
import { Sparkles } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import ProgressBar from '@/components/common/ProgressBar.vue'
import { BUFFER_ACTIVITIES } from '@/data/learningRoadmap'
import { useLearningStore } from '@/stores/learning'
import { usePreferencesStore } from '@/stores/preferences'
import { addDaysISO, formatDayMonth, parseISODate } from '@/utils/date'

/** Four-month roadmap with month, week and overall progress. Selecting a month/week filters the planner. */
defineProps<{ selectedMonth: number | 'all'; selectedWeek: number | 'all' }>()
const emit = defineEmits<{ select: [month: number, week: number | 'all'] }>()

const learning = useLearningStore()
const { monthSummaries, overallProgress, currentMonth, currentWeek, inBuffer } = storeToRefs(learning)
const { challenge } = storeToRefs(usePreferencesStore())

const short = (iso: string) => formatDayMonth(parseISODate(iso))
function monthRange(month: number): string {
  return `${short(learning.weekDateRange(month, 1).start)} – ${short(learning.weekDateRange(month, 4).end)}`
}
function weekRange(month: number, week: number): string {
  const { start, end } = learning.weekDateRange(month, week)
  return `${short(start)} – ${short(end)}`
}
const buffer = computed(() => {
  const { startDate, coreDays, totalDays, bufferDays } = challenge.value
  if (bufferDays <= 0) return null
  return { from: coreDays + 1, to: totalDays, range: `${short(addDaysISO(startDate, coreDays))} – ${short(addDaysISO(startDate, totalDays - 1))}` }
})
</script>

<template>
  <BaseCard :title="`${challenge.totalDays}-day roadmap`" :description="`16 core weeks + ${challenge.bufferDays} buffer days · day ${challenge.currentDay} elapsed`">
    <div class="mb-5">
      <div class="mb-1.5 flex items-baseline justify-between text-xs">
        <span class="text-ink-muted">Topics completed</span>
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
                <span class="min-w-0 truncate text-sm font-medium text-ink">
                  {{ month.title }}
                  <span class="text-xs font-normal text-ink-faint">· {{ monthRange(month.number) }}</span>
                </span>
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
              :title="weekRange(month.number, week.week)"
              :aria-label="`Month ${month.number} week ${week.week}, ${weekRange(month.number, week.week)}: ${week.progress.completed} of ${week.progress.total} done`"
              :aria-pressed="selectedMonth === month.number && selectedWeek === week.week"
              @click="emit('select', month.number, week.week)"
            >
              <span class="flex items-center justify-between text-[10px] tabular-nums">
                <span :class="!inBuffer && month.number === currentMonth && week.week === currentWeek ? 'font-semibold text-accent' : 'text-ink-muted'">
                  W{{ week.week }}
                </span>
                <span class="text-ink-faint">{{ week.progress.completed }}/{{ week.progress.total }}</span>
              </span>
              <ProgressBar class="mt-1" :value="week.progress.percent" :label="`Week ${week.week} progress`" :tone="week.progress.percent === 100 ? 'success' : 'accent'" />
            </button>
          </div>
        </div>
      </li>
      <li v-if="buffer">
        <div class="rounded-lg border p-3" :class="inBuffer ? 'border-accent/40 bg-accent/[0.04]' : 'border-dashed border-line'">
          <p class="flex items-center gap-3 text-sm">
            <span class="flex size-7 shrink-0 items-center justify-center rounded-md border border-line bg-surface-2 text-ink-faint">
              <Sparkles class="size-3.5" aria-hidden="true" />
            </span>
            <span class="min-w-0">
              <span class="font-medium text-ink">Buffer · days {{ buffer.from }}–{{ buffer.to }}</span>
              <span class="text-xs text-ink-faint"> · {{ buffer.range }}</span>
              <span class="block text-xs text-ink-faint">Catch-up first, then revision, project completion and mock interviews</span>
            </span>
          </p>
          <ul class="mt-2 flex flex-wrap gap-1.5 pl-10">
            <li v-for="a in BUFFER_ACTIVITIES.slice(0, buffer.to - buffer.from + 1)" :key="a.title" class="rounded border border-line px-1.5 py-0.5 text-[10px] text-ink-faint" :title="a.description">
              {{ a.title }}
            </li>
          </ul>
        </div>
      </li>
    </ol>
  </BaseCard>
</template>
