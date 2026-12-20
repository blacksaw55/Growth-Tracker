<script setup lang="ts">
import {
  ArrowRight,
  BookOpen,
  CalendarArrowUp,
  CalendarClock,
  CalendarX,
  Check,
  ChevronDown,
  Clock,
  History,
  PartyPopper,
  Play,
  RotateCcw,
  Sparkles,
  Undo2,
} from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'
import AppBadge from '@/components/common/AppBadge.vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { buttonClass } from '@/components/common/button'
import EmptyState from '@/components/common/EmptyState.vue'
import ProgressBar from '@/components/common/ProgressBar.vue'
import { todayISO } from '@/composables/useNow'
import { useLearningStore } from '@/stores/learning'
import { usePreferencesStore } from '@/stores/preferences'
import type { LearningTopic, PlannedChunk, PlannedDay } from '@/types/learning'
import { addDaysISO, formatShortDate, formatTimeRange, parseISODate, weekdayName, weekdayOf } from '@/utils/date'
import { formatDuration, formatMinutes, percent } from '@/utils/progress'
import InterviewDrillCard from './InterviewDrillCard.vue'
import SessionBreakdownBar from './SessionBreakdownBar.vue'
import TopicStatusBadge from './TopicStatusBadge.vue'
import TopicStudyGuide from './TopicStudyGuide.vue'

/**
 * Today's planned study — shared by the dashboard (compact, links to the
 * Learning page) and the Learning page (study guide, timer and rescheduling).
 */
const props = withDefaults(defineProps<{ context?: 'dashboard' | 'learning' }>(), { context: 'dashboard' })

const learning = useLearningStore()
const {
  todayPlan,
  todayChunks,
  todayTopic,
  tomorrowPlan,
  nextStudyDay,
  nextPendingTopic,
  plannedTodayMinutes,
  todayStudySeconds,
  months,
  timer,
  topicById,
  schedule,
} = storeToRefs(learning)
const { challenge } = storeToRefs(usePreferencesStore())

const showGuide = ref(false)
const actionMessage = ref<{ tone: 'error' | 'info'; text: string } | null>(null)

const mainChunks = computed(() => todayChunks.value.filter((c) => c.topic.id === todayTopic.value?.id))
const mainChunk = computed<PlannedChunk | null>(() => mainChunks.value[0]?.chunk ?? null)
const mainMinutes = computed(() => mainChunks.value.reduce((sum, c) => sum + c.chunk.minutes, 0))
const otherChunks = computed(() => todayChunks.value.filter((c) => c.topic.id !== todayTopic.value?.id))
const progress = computed(() => (todayTopic.value ? learning.topicProgress(todayTopic.value) : null))
const isDone = computed(() => progress.value?.status === 'completed')
const allDone = computed(() => todayChunks.value.length > 0 && todayChunks.value.every((c) => c.topic.completedAt !== null))
const monthTitle = (topic: LearningTopic) => months.value.find((m) => m.number === topic.month)?.title ?? ''

const isSkipped = computed(() => todayPlan.value?.skipped ?? false)
const isBufferDay = computed(() => todayPlan.value?.kind === 'buffer')
const bufferActivity = computed(() => (isBufferDay.value ? learning.bufferActivityFor(challenge.value.currentDay) : null))

function slotLabel(chunk: PlannedChunk): string {
  const slot = chunk.slotId ? schedule.value.find((s) => s.id === chunk.slotId) : undefined
  return slot ? formatTimeRange(slot.start, slot.end) : 'Flexible'
}

function dayLabel(date: string): string {
  if (date === addDaysISO(todayISO.value, 1)) return 'Tomorrow'
  return formatShortDate(parseISODate(date))
}

function describeDay(day: PlannedDay): string {
  const first = day.chunks[0]
  const topic = first ? topicById.value.get(first.topicId) : undefined
  if (!first || !topic) return ''
  const more = day.chunks.length > 1 ? ` + ${day.chunks.length - 1} more` : ''
  return `${topic.title}${first.parts > 1 ? ` (part ${first.part}/${first.parts})` : ''} · ${formatMinutes(day.plannedMinutes)}${more}`
}

/** What to say about tomorrow: its plan, or why there is none and what's next. */
const tomorrowLine = computed(() => {
  const tomorrow = tomorrowPlan.value
  if (!tomorrow) return null
  if (tomorrow.skipped) return { label: 'Tomorrow', text: 'Skipped', next: nextStudyDay.value }
  if (tomorrow.chunks.length) return { label: 'Tomorrow', text: describeDay(tomorrow), next: null }
  const reason = tomorrow.capacityMinutes === 0 ? `No study slot on ${weekdayName(weekdayOf(tomorrow.date))}` : 'Free — this week’s topics are planned'
  return { label: 'Tomorrow', text: reason, next: nextStudyDay.value }
})

const studiedPercent = computed(() => percent(todayStudySeconds.value, plannedTodayMinutes.value * 60))

function startTimer(topic: LearningTopic | null): void {
  if (!topic) return
  const result = learning.startTimer(topic.id)
  actionMessage.value = result.ok ? null : { tone: 'error', text: result.error }
}

function postpone(): void {
  if (!todayTopic.value) return
  const title = todayTopic.value.title
  const result = learning.postponeTopic(todayTopic.value.id, addDaysISO(todayISO.value, 1))
  actionMessage.value = result.ok
    ? { tone: 'info', text: `Moved “${title}” to tomorrow or the next study slot. Today’s plan was updated.` }
    : { tone: 'error', text: result.error }
}

function skipToday(): void {
  const result = learning.skipDay(todayISO.value)
  actionMessage.value = result.ok
    ? { tone: 'info', text: 'Today is skipped. Its study time moves to the next study days.' }
    : { tone: 'error', text: result.error }
}

const headerDescription = computed(() => {
  const day =
    challenge.value.phase === 'not-started'
      ? `Starts ${formatShortDate(parseISODate(challenge.value.startDate))}`
      : `Day ${challenge.value.currentDay} of ${challenge.value.totalDays}`
  return plannedTodayMinutes.value > 0 ? `${day} · ${formatMinutes(plannedTodayMinutes.value)} planned` : day
})
</script>

<template>
  <BaseCard :title="props.context === 'dashboard' ? 'Today’s learning' : 'Today’s task'" :description="headerDescription">
    <template #actions>
      <TopicStatusBadge v-if="progress && !allDone" :status="progress.status" />
      <AppBadge v-else-if="allDone" tone="success"><Check /> Done for today</AppBadge>
      <AppBadge v-else-if="isSkipped" tone="warning"><CalendarX /> Skipped</AppBadge>
    </template>

    <div class="flex h-full flex-col">
      <!-- ── Something is planned today ── -->
      <template v-if="todayTopic && mainChunk">
        <div class="flex flex-wrap items-center gap-2">
          <p class="text-[11px] font-medium uppercase tracking-wider text-accent">
            Month {{ todayTopic.month }} · Week {{ todayTopic.week }} · {{ monthTitle(todayTopic) }}
          </p>
          <AppBadge v-if="mainChunk.carriedFrom" tone="warning">
            <History /> Carried over from {{ formatShortDate(parseISODate(mainChunk.carriedFrom)) }}
          </AppBadge>
        </div>
        <h3 class="mt-1.5 text-lg font-semibold tracking-tight text-ink">
          {{ todayTopic.title }}
          <span v-if="mainChunk.parts > 1" class="text-sm font-normal text-ink-faint">· part {{ mainChunk.part }} of {{ mainChunk.parts }}</span>
        </h3>
        <p v-if="props.context === 'learning'" class="mt-1.5 text-sm leading-relaxed text-ink-muted">{{ todayTopic.description }}</p>

        <dl class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-muted">
          <div class="flex items-center gap-1.5">
            <dt class="sr-only">Planned today</dt>
            <Clock class="size-3.5 text-ink-faint" aria-hidden="true" />
            <dd>{{ formatMinutes(mainMinutes) }} today <span class="text-ink-faint">(topic estimate {{ formatMinutes(todayTopic.estimatedMinutes) }})</span></dd>
          </div>
          <div class="flex items-center gap-1.5">
            <dt class="sr-only">Study slot</dt>
            <CalendarClock class="size-3.5 text-ink-faint" aria-hidden="true" />
            <dd>{{ mainChunks.map((c) => slotLabel(c.chunk)).join(' · ') }}</dd>
          </div>
        </dl>

        <SessionBreakdownBar class="mt-4" :breakdown="mainChunk.breakdown" :compact="props.context === 'dashboard'" />

        <ul v-if="otherChunks.length" class="mt-4 space-y-1.5" aria-label="Also planned today">
          <li
            v-for="{ chunk, topic } in otherChunks"
            :key="`${chunk.topicId}-${chunk.slotId}`"
            class="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-2/40 px-3 py-2 text-xs"
          >
            <span class="min-w-0">
              <span class="block text-ink-faint">{{ slotLabel(chunk) }} · {{ formatMinutes(chunk.minutes) }}</span>
              <span class="block truncate" :class="topic.completedAt ? 'text-ink-faint line-through' : 'text-ink'">
                {{ topic.title }}<span v-if="chunk.parts > 1" class="text-ink-faint"> · part {{ chunk.part }}/{{ chunk.parts }}</span>
              </span>
            </span>
            <Check v-if="topic.completedAt" class="size-4 shrink-0 text-success" aria-label="Completed" />
          </li>
        </ul>

        <!-- Planned vs. actual — kept separate -->
        <div class="mt-4">
          <div class="mb-1.5 flex justify-between gap-2 text-xs text-ink-faint">
            <span>Studied today</span>
            <span class="tabular-nums"><span class="text-ink">{{ formatDuration(todayStudySeconds) }}</span> of {{ formatMinutes(plannedTodayMinutes) }} planned</span>
          </div>
          <ProgressBar :value="studiedPercent" :tone="studiedPercent >= 100 ? 'success' : 'accent'" label="Studied today vs planned" />
        </div>

        <p v-if="allDone" class="mt-4 flex items-start gap-2 rounded-lg border border-success/20 bg-success/[0.05] px-3 py-2 text-xs text-success">
          <Sparkles class="mt-px size-3.5 shrink-0" aria-hidden="true" />
          <span>
            Today’s plan is done.
            <template v-if="nextPendingTopic">Optional: study ahead with <span class="text-ink">{{ nextPendingTopic.title }}</span> or revise today’s notes.</template>
          </span>
        </p>

        <template v-if="props.context === 'learning'">
          <button
            type="button"
            class="mt-4 inline-flex items-center gap-1.5 self-start text-xs font-medium text-ink-muted hover:text-ink"
            :aria-expanded="showGuide"
            @click="showGuide = !showGuide"
          >
            <BookOpen class="size-3.5" aria-hidden="true" />
            {{ showGuide ? 'Hide' : 'Show' }} study guide
            <ChevronDown class="size-3.5 transition-transform" :class="{ 'rotate-180': showGuide }" aria-hidden="true" />
          </button>
          <div v-if="showGuide" class="mt-3 space-y-4 border-t border-line pt-4">
            <TopicStudyGuide :topic="todayTopic" />
            <InterviewDrillCard :month="todayTopic.month" :week="todayTopic.week" />
          </div>
        </template>
      </template>

      <!-- ── Nothing planned today ── -->
      <template v-else>
        <EmptyState
          v-if="challenge.phase === 'not-started'"
          :icon="CalendarClock"
          title="The challenge hasn’t started yet"
          :description="`Day 1 is ${formatShortDate(parseISODate(challenge.startDate))}. You can change the start date in Settings.`"
        />
        <EmptyState
          v-else-if="isSkipped"
          :icon="CalendarX"
          title="You skipped today"
          description="Nothing is marked done — today’s study moved to the next study days."
        >
          <AppButton size="sm" @click="learning.unskipDay(todayISO)"><Undo2 /> Undo skip</AppButton>
        </EmptyState>
        <EmptyState
          v-else-if="bufferActivity && !nextPendingTopic"
          :icon="Sparkles"
          :title="`Buffer day · ${bufferActivity.title}`"
          :description="bufferActivity.description"
        />
        <EmptyState
          v-else-if="!nextPendingTopic"
          :icon="PartyPopper"
          title="Roadmap complete"
          description="Every topic is done. Add a custom topic to keep going, or use the time for revision and mock interviews."
        />
        <EmptyState
          v-else-if="(todayPlan?.capacityMinutes ?? 0) === 0"
          :icon="CalendarClock"
          title="No study slot today"
          :description="`Rest day for learning. If you want to study anyway, the next topic is “${nextPendingTopic.title}”.`"
        />
        <EmptyState
          v-else
          :icon="Sparkles"
          title="Flex time"
          description="This week’s topics are already planned. Use today’s slot for revision and this week’s interview drill, or study ahead."
        />
      </template>

      <p
        v-if="actionMessage"
        class="mt-3 text-xs"
        :class="actionMessage.tone === 'error' ? 'text-red-300' : 'text-ink-muted'"
        :role="actionMessage.tone === 'error' ? 'alert' : 'status'"
      >
        {{ actionMessage.text }}
      </p>

      <!-- Tomorrow -->
      <div v-if="tomorrowLine" class="mt-4 rounded-lg border border-line bg-surface-2/30 px-3 py-2 text-xs">
        <p class="text-ink-muted">
          <span class="font-medium text-ink">{{ tomorrowLine.label }}:</span> {{ tomorrowLine.text }}
        </p>
        <p v-if="tomorrowLine.next" class="mt-0.5 text-ink-faint">
          Next study day: {{ dayLabel(tomorrowLine.next.date) }} — {{ describeDay(tomorrowLine.next) }}
        </p>
      </div>

      <!-- Actions -->
      <div class="mt-auto flex flex-wrap items-center justify-end gap-2 pt-5">
        <template v-if="props.context === 'learning' && challenge.phase !== 'not-started'">
          <AppButton v-if="todayTopic && !allDone && !isSkipped" size="sm" variant="ghost" @click="skipToday">
            <CalendarX /> Skip today
          </AppButton>
          <AppButton v-if="todayTopic && !isDone" size="sm" variant="ghost" @click="postpone">
            <CalendarArrowUp /> Move to tomorrow
          </AppButton>
        </template>

        <RouterLink v-if="props.context === 'dashboard'" :to="{ name: 'learning' }" :class="buttonClass('ghost')">
          Open Learning <ArrowRight />
        </RouterLink>
        <template v-else-if="timer.status === 'idle'">
          <AppButton v-if="todayTopic && !isDone" variant="secondary" @click="startTimer(todayTopic)"><Play /> Start timer</AppButton>
          <AppButton v-else-if="nextPendingTopic && challenge.phase !== 'not-started'" variant="secondary" @click="startTimer(nextPendingTopic)">
            <Play /> Study ahead
          </AppButton>
        </template>

        <AppButton
          v-if="todayTopic"
          :variant="isDone ? 'secondary' : 'primary'"
          :aria-pressed="isDone"
          @click="learning.setTopicCompleted(todayTopic.id, !isDone)"
        >
          <template v-if="isDone"><RotateCcw /> Undo completion</template>
          <template v-else><Check /> Mark as complete</template>
        </AppButton>
      </div>
    </div>
  </BaseCard>
</template>
