<script setup lang="ts">
import { CalendarArrowUp, CalendarClock, ChevronDown, Clock, History, Pencil, Play, Timer, Trash2, Undo2, X } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed, ref, useId } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import CheckboxControl from '@/components/common/CheckboxControl.vue'
import ProgressBar from '@/components/common/ProgressBar.vue'
import { useLearningStore } from '@/stores/learning'
import type { LearningTopic, Priority } from '@/types/learning'
import { todayISO } from '@/composables/useNow'
import { addDaysISO, formatDayMonth, formatShortDate, formatTimeRange, parseISODate } from '@/utils/date'
import { formatDuration, formatMinutes } from '@/utils/progress'
import LearningNotes from './LearningNotes.vue'
import LogTimeForm from './LogTimeForm.vue'
import TopicStatusBadge from './TopicStatusBadge.vue'
import TopicStudyGuide from './TopicStudyGuide.vue'

const props = defineProps<{ topic: LearningTopic }>()
const emit = defineEmits<{ edit: [topic: LearningTopic] }>()

const learning = useLearningStore()
const { timer, schedule } = storeToRefs(learning)

const expanded = ref(false)
const loggingTime = ref(false)
const confirmingDelete = ref(false)
const actionError = ref<string | null>(null)
const panelId = useId()

const progress = computed(() => learning.topicProgress(props.topic))
const isDone = computed(() => progress.value.status === 'completed')
const sessions = computed(() => (expanded.value ? learning.sessionsForTopic(props.topic.id).slice(0, 5) : []))
const isTimerTopic = computed(() => timer.value.status !== 'idle' && timer.value.topicId === props.topic.id)

/** When this topic is next planned (from the study planner). */
const nextPlanned = computed(() => (isDone.value ? null : learning.nextPlannedFor(props.topic.id)))
const postponedUntil = computed(() => learning.postponedUntil(props.topic.id))
const nextPlannedLabel = computed(() => {
  const next = nextPlanned.value
  if (!next) return null
  const day = next.date === todayISO.value ? 'Today' : next.date === addDaysISO(todayISO.value, 1) ? 'Tomorrow' : formatShortDate(parseISODate(next.date))
  const slot = next.chunk.slotId ? schedule.value.find((s) => s.id === next.chunk.slotId) : undefined
  const part = next.chunk.parts > 1 ? ` · part ${next.chunk.part}/${next.chunk.parts}` : ''
  return `${day}${slot ? ` ${formatTimeRange(slot.start, slot.end)}` : ''} · ${formatMinutes(next.chunk.minutes)}${part}`
})

function postpone(): void {
  const base = nextPlanned.value?.date && nextPlanned.value.date > todayISO.value ? nextPlanned.value.date : todayISO.value
  const result = learning.postponeTopic(props.topic.id, addDaysISO(base, 1))
  actionError.value = result.ok ? null : result.error
}

const PRIORITY: Record<Priority, { label: string; class: string }> = {
  high: { label: 'High', class: 'text-warning' },
  medium: { label: 'Medium', class: 'text-ink-muted' },
  low: { label: 'Low', class: 'text-ink-faint' },
}

function startTimer(): void {
  const result = learning.startTimer(props.topic.id)
  actionError.value = result.ok ? null : result.error
}

function remove(): void {
  const result = learning.deleteTopic(props.topic.id)
  actionError.value = result.ok ? null : result.error
  confirmingDelete.value = false
}
</script>

<template>
  <li
    class="rounded-lg border transition-colors duration-150"
    :class="expanded ? 'border-line-strong bg-surface-2/50' : 'border-line bg-surface hover:border-line-strong'"
  >
    <div class="flex items-start gap-3 p-3">
      <CheckboxControl
        :model-value="isDone"
        :label="`${topic.title}: ${isDone ? 'completed' : 'mark as complete'}`"
        class="mt-0.5 flex"
        @update:model-value="learning.setTopicCompleted(topic.id, $event)"
      />

      <button
        type="button"
        class="flex min-w-0 flex-1 items-start justify-between gap-3 text-left"
        :aria-expanded="expanded"
        :aria-controls="panelId"
        @click="expanded = !expanded"
      >
        <span class="min-w-0">
          <span
            class="block text-sm font-medium transition-colors"
            :class="isDone ? 'text-ink-faint line-through decoration-ink-faint/60' : 'text-ink'"
          >
            {{ topic.title }}
          </span>
          <span class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-faint">
            <span :class="PRIORITY[topic.priority].class">{{ PRIORITY[topic.priority].label }} priority</span>
            <span class="inline-flex items-center gap-1"><Clock class="size-3" aria-hidden="true" />{{ formatMinutes(topic.estimatedMinutes) }}</span>
            <span v-if="progress.studiedSeconds > 0" class="inline-flex items-center gap-1">
              <Timer class="size-3" aria-hidden="true" />{{ formatDuration(progress.studiedSeconds) }} studied
            </span>
            <span v-if="topic.isCustom" class="rounded border border-line px-1 text-[10px] uppercase tracking-wide">Custom</span>
            <span v-if="isTimerTopic" class="text-accent">● Timer {{ timer.status }}</span>
            <span v-if="nextPlannedLabel" class="inline-flex items-center gap-1 text-ink-muted">
              <CalendarClock class="size-3" aria-hidden="true" />{{ nextPlannedLabel }}
            </span>
          </span>
        </span>
        <span class="flex shrink-0 items-center gap-2">
          <TopicStatusBadge class="hidden sm:inline-flex" :status="progress.status" />
          <ChevronDown class="size-4 text-ink-faint transition-transform" :class="{ 'rotate-180': expanded }" aria-hidden="true" />
        </span>
      </button>
    </div>

    <div v-if="expanded" :id="panelId" class="space-y-4 border-t border-line px-3 pb-4 pt-3 sm:pl-10">
      <div class="sm:hidden"><TopicStatusBadge :status="progress.status" /></div>
      <p class="text-sm leading-relaxed text-ink-muted">{{ topic.description || 'No description yet.' }}</p>

      <p v-if="postponedUntil" class="flex flex-wrap items-center gap-2 text-xs text-warning">
        <CalendarArrowUp class="size-3.5" aria-hidden="true" />
        Postponed — not planned before {{ formatShortDate(parseISODate(postponedUntil)) }}.
        <AppButton size="sm" variant="ghost" @click="learning.clearPostpone(topic.id)"><Undo2 /> Undo</AppButton>
      </p>

      <div>
        <div class="mb-1.5 flex justify-between gap-2 text-xs text-ink-faint">
          <span>Topic progress</span>
          <span class="tabular-nums">{{ formatDuration(progress.studiedSeconds) }} of {{ formatMinutes(topic.estimatedMinutes) }}</span>
        </div>
        <ProgressBar :value="progress.percent" :tone="isDone ? 'success' : 'accent'" :label="`${topic.title} progress`" />
      </div>

      <div class="flex flex-wrap gap-2">
        <AppButton v-if="!isDone && timer.status === 'idle'" size="sm" @click="startTimer"><Play /> Start timer</AppButton>
        <AppButton size="sm" @click="loggingTime = !loggingTime"><History /> Log time</AppButton>
        <AppButton size="sm" @click="emit('edit', topic)"><Pencil /> Edit</AppButton>
        <AppButton v-if="nextPlanned" size="sm" variant="ghost" @click="postpone"><CalendarArrowUp /> Postpone a day</AppButton>
        <template v-if="topic.isCustom">
          <AppButton v-if="!confirmingDelete" size="sm" variant="ghost" @click="confirmingDelete = true"><Trash2 /> Delete</AppButton>
          <span v-else class="inline-flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/5 py-1 pl-2.5 pr-1 text-xs text-red-200">
            Delete this topic?
            <AppButton size="sm" variant="danger" @click="remove">Delete</AppButton>
            <AppButton size="sm" variant="ghost" @click="confirmingDelete = false">Keep</AppButton>
          </span>
        </template>
      </div>
      <p v-if="actionError" class="text-xs text-red-300" role="alert">{{ actionError }}</p>

      <LogTimeForm v-if="loggingTime" :topic-id="topic.id" @done="loggingTime = false" />

      <details class="group rounded-lg border border-line bg-surface/60 p-3 [&_summary::-webkit-details-marker]:hidden">
        <summary class="flex cursor-pointer list-none items-center justify-between text-xs font-medium text-ink-muted hover:text-ink">
          Study guide · objectives, resources, exercises, interview questions
          <ChevronDown class="size-3.5 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <TopicStudyGuide class="mt-3" :topic="topic" />
      </details>

      <LearningNotes :topic-id="topic.id" :notes="topic.notes" />

      <div v-if="sessions.length">
        <p class="mb-1.5 text-xs font-medium text-ink-muted">Recent sessions</p>
        <ul class="divide-y divide-line rounded-lg border border-line">
          <li v-for="session in sessions" :key="session.id" class="flex items-center justify-between gap-2 px-3 py-1.5 text-xs">
            <span class="text-ink-muted">
              {{ formatDayMonth(parseISODate(session.date)) }} ·
              <span class="text-ink">{{ formatDuration(session.durationSeconds) }}</span>
              <span class="text-ink-faint"> · {{ session.source === 'timer' ? 'timer' : 'logged' }}</span>
            </span>
            <button
              type="button"
              class="rounded p-1 text-ink-faint transition-colors hover:bg-surface-3 hover:text-ink"
              :aria-label="`Remove ${formatDuration(session.durationSeconds)} session`"
              @click="learning.deleteSession(session.id)"
            >
              <X class="size-3.5" />
            </button>
          </li>
        </ul>
      </div>
    </div>
  </li>
</template>
