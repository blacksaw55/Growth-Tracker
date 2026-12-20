<script setup lang="ts">
import { ArrowRight, CalendarClock, Check, Clock, PartyPopper, Play, RotateCcw, Timer } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { buttonClass } from '@/components/common/button'
import EmptyState from '@/components/common/EmptyState.vue'
import ProgressBar from '@/components/common/ProgressBar.vue'
import { useLearningStore } from '@/stores/learning'
import { formatTimeRange } from '@/utils/date'
import { formatDuration, formatMinutes } from '@/utils/progress'
import TopicStatusBadge from './TopicStatusBadge.vue'

/**
 * "Today's learning" — shared by the dashboard (with a link to the Learning
 * page) and the Learning page (with a Start-timer action).
 */
const props = withDefaults(defineProps<{ context?: 'dashboard' | 'learning' }>(), { context: 'dashboard' })

const learning = useLearningStore()
const { todayTopic, upNextTopic, todaySlots, todayCapacityMinutes, todayStudySeconds, months, timer } = storeToRefs(learning)

const progress = computed(() => (todayTopic.value ? learning.topicProgress(todayTopic.value) : null))
const monthTitle = computed(() => months.value.find((m) => m.number === todayTopic.value?.month)?.title ?? '')
const isDone = computed(() => progress.value?.status === 'completed')
const timerError = ref<string | null>(null)

function startTimer(): void {
  if (!todayTopic.value) return
  const result = learning.startTimer(todayTopic.value.id)
  timerError.value = result.ok ? null : result.error
}
</script>

<template>
  <BaseCard
    :title="props.context === 'dashboard' ? 'Today’s learning' : 'Today’s task'"
    :description="todayTopic ? `Month ${todayTopic.month} · Week ${todayTopic.week}` : 'Roadmap'"
  >
    <template #actions>
      <TopicStatusBadge v-if="progress" :status="progress.status" />
    </template>

    <EmptyState
      v-if="!todayTopic"
      :icon="PartyPopper"
      title="Roadmap complete"
      description="Every topic is done. Add a custom topic on the Learning page to keep going."
    >
      <RouterLink v-if="props.context === 'dashboard'" :to="{ name: 'learning' }" :class="buttonClass('secondary', 'sm')">
        Open Learning <ArrowRight />
      </RouterLink>
    </EmptyState>

    <div v-else class="flex h-full flex-col">
      <p class="text-[11px] font-medium uppercase tracking-wider text-accent">Month {{ todayTopic.month }} · {{ monthTitle }}</p>
      <h3 class="mt-1.5 text-lg font-semibold tracking-tight text-ink">{{ todayTopic.title }}</h3>
      <p class="mt-2 text-sm leading-relaxed text-ink-muted">{{ todayTopic.description }}</p>

      <dl class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-muted">
        <div class="flex items-center gap-1.5">
          <dt class="sr-only">Estimated duration</dt>
          <Clock class="size-3.5 text-ink-faint" aria-hidden="true" />
          <dd>Estimate {{ formatMinutes(todayTopic.estimatedMinutes) }}</dd>
        </div>
        <div class="flex items-center gap-1.5">
          <dt class="sr-only">Today's study slots</dt>
          <CalendarClock class="size-3.5 text-ink-faint" aria-hidden="true" />
          <dd v-if="todaySlots.length">
            {{ todaySlots.map((s) => formatTimeRange(s.start, s.end)).join(' · ') }}
            <span class="text-ink-faint">({{ formatMinutes(todayCapacityMinutes) }} today)</span>
          </dd>
          <dd v-else>No study slot today</dd>
        </div>
        <div class="flex items-center gap-1.5">
          <dt class="sr-only">Studied today</dt>
          <Timer class="size-3.5 text-ink-faint" aria-hidden="true" />
          <dd>{{ formatDuration(todayStudySeconds) }} studied today</dd>
        </div>
      </dl>

      <div v-if="progress" class="mt-5">
        <div class="mb-1.5 flex justify-between gap-2 text-xs text-ink-faint">
          <span>Topic progress</span>
          <span class="tabular-nums">{{ formatDuration(progress.studiedSeconds) }} of {{ formatMinutes(todayTopic.estimatedMinutes) }}</span>
        </div>
        <ProgressBar :value="progress.percent" :tone="isDone ? 'success' : 'accent'" label="Today's topic progress" />
      </div>

      <p v-if="isDone && upNextTopic" class="mt-4 text-xs text-ink-muted">
        Up next: <span class="text-ink">{{ upNextTopic.title }}</span>
      </p>
      <p v-if="timerError" class="mt-3 text-xs text-red-300" role="alert">{{ timerError }}</p>

      <div class="mt-auto flex flex-wrap items-center justify-end gap-2 pt-5">
        <RouterLink v-if="props.context === 'dashboard'" :to="{ name: 'learning' }" :class="buttonClass('ghost')">
          Open Learning
          <ArrowRight />
        </RouterLink>
        <AppButton v-else-if="!isDone && timer.status === 'idle'" variant="secondary" @click="startTimer">
          <Play />
          Start timer
        </AppButton>
        <AppButton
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
