<script setup lang="ts">
import { ChevronDown, MessagesSquare, TriangleAlert } from '@lucide/vue'
import { computed, ref } from 'vue'
import AppBadge from '@/components/common/AppBadge.vue'
import ProgressBar from '@/components/common/ProgressBar.vue'
import type { ProgressSummary } from '@/types/common'
import type { LearningTopic } from '@/types/learning'
import { formatMinutes } from '@/utils/progress'
import InterviewDrillCard from './InterviewDrillCard.vue'
import LearningTaskCard from './LearningTaskCard.vue'

const props = defineProps<{
  month: number
  monthTitle: string
  week: number
  /** Topics to show (may be filtered). */
  topics: LearningTopic[]
  /** Totals for the whole week, regardless of filters. */
  progress: ProgressSummary
  plannedMinutes: number
  capacityMinutes: number
  isCurrent: boolean
  /** e.g. `21 Dec – 27 Dec` */
  dateRange: string
}>()

const showDrill = ref(false)

const emit = defineEmits<{ edit: [topic: LearningTopic] }>()

const overCapacity = computed(() => props.plannedMinutes > props.capacityMinutes)
</script>

<template>
  <section
    class="rounded-xl border bg-surface p-4 sm:p-5"
    :class="isCurrent ? 'border-accent/30' : 'border-line'"
    :aria-label="`Month ${month}, week ${week}`"
  >
    <header class="flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="text-[11px] font-medium uppercase tracking-wider text-ink-faint">Month {{ month }} · {{ monthTitle }}</p>
        <h3 class="mt-0.5 flex items-center gap-2 text-sm font-semibold text-ink">
          Week {{ week }}
          <span class="text-xs font-normal text-ink-faint">{{ dateRange }}</span>
          <AppBadge v-if="isCurrent" tone="accent">This week</AppBadge>
        </h3>
      </div>
      <div class="text-right text-xs">
        <p class="tabular-nums text-ink-muted">{{ progress.completed }} / {{ progress.total }} done</p>
        <p class="mt-0.5 tabular-nums" :class="overCapacity ? 'text-warning' : 'text-ink-faint'">
          {{ formatMinutes(plannedMinutes) }} planned of {{ formatMinutes(capacityMinutes) }}
        </p>
      </div>
    </header>

    <ProgressBar class="mt-3" :value="progress.percent" :label="`Month ${month} week ${week} progress`" />

    <p v-if="overCapacity" class="mt-3 flex items-start gap-2 text-xs text-warning">
      <TriangleAlert class="mt-px size-3.5 shrink-0" aria-hidden="true" />
      This week is planned beyond your study slots. Shorten estimates or add slots to the schedule.
    </p>

    <button
      type="button"
      class="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink"
      :aria-expanded="showDrill"
      @click="showDrill = !showDrill"
    >
      <MessagesSquare class="size-3.5 text-warning" aria-hidden="true" />
      Interview drill for this week
      <ChevronDown class="size-3.5 transition-transform" :class="{ 'rotate-180': showDrill }" aria-hidden="true" />
    </button>
    <InterviewDrillCard v-if="showDrill" class="mt-2" :month="month" :week="week" />

    <ul class="mt-4 space-y-2">
      <LearningTaskCard v-for="topic in topics" :key="topic.id" :topic="topic" @edit="emit('edit', $event)" />
    </ul>
    <p v-if="topics.length < progress.total" class="mt-2 text-xs text-ink-faint">
      Showing {{ topics.length }} of {{ progress.total }} topics in this week (filtered).
    </p>
  </section>
</template>
