<script setup lang="ts">
import { Pause, Play, Square, Trash2 } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { useLearningStore } from '@/stores/learning'
import { formatClock, formatDuration } from '@/utils/progress'

const learning = useLearningStore()
const { timer, topics, todayTopic, months, todayStudySeconds, weekStudySeconds, topicById } = storeToRefs(learning)

const selectId = useId()
const nowMs = ref(Date.now())
const message = ref<{ tone: 'success' | 'error'; text: string } | null>(null)
const confirmingDiscard = ref(false)
let ticker: ReturnType<typeof setInterval> | undefined

/** Tick once a second only while the timer runs. Elapsed time is derived from timestamps, so it survives refreshes. */
watch(
  () => timer.value.status,
  (status) => {
    if (status === 'running' && ticker === undefined) {
      ticker = setInterval(() => (nowMs.value = Date.now()), 1000)
    } else if (status !== 'running' && ticker !== undefined) {
      clearInterval(ticker)
      ticker = undefined
    }
    nowMs.value = Date.now()
  },
  { immediate: true },
)
onBeforeUnmount(() => ticker !== undefined && clearInterval(ticker))

const elapsedMs = computed(() => learning.timerElapsedMs(nowMs.value))

/** When idle, the picker defaults to today's topic; while active it edits the timer's topic. */
const idleSelection = ref<string | null>(null)
const selectedTopicId = computed<string | null>({
  get: () => (timer.value.status === 'idle' ? (idleSelection.value ?? todayTopic.value?.id ?? null) : timer.value.topicId),
  set: (id) => {
    if (timer.value.status === 'idle') idleSelection.value = id
    else learning.setTimerTopic(id)
  },
})

const groupedTopics = computed(() =>
  months.value.map((m) => ({ month: m, topics: topics.value.filter((t) => t.month === m.number) })),
)

function start(): void {
  message.value = null
  if (!selectedTopicId.value) return
  const result = learning.startTimer(selectedTopicId.value)
  if (!result.ok) message.value = { tone: 'error', text: result.error }
}

function stop(): void {
  const seconds = Math.floor(learning.timerElapsedMs() / 1000)
  const title = timer.value.topicId ? topicById.value.get(timer.value.topicId)?.title : undefined
  const result = learning.stopTimer()
  message.value = result.ok
    ? { tone: 'success', text: `Saved ${formatDuration(seconds)}${title ? ` to “${title}”` : ''}.` }
    : { tone: 'error', text: result.error }
}

function discard(): void {
  learning.discardTimer()
  confirmingDiscard.value = false
  message.value = null
}

const statusLabel = computed(() => ({ idle: 'Ready', running: 'Running', paused: 'Paused' })[timer.value.status])
</script>

<template>
  <BaseCard title="Study timer" description="Time is saved to the selected topic">
    <template #actions>
      <span
        class="inline-flex items-center gap-1.5 text-xs"
        :class="timer.status === 'running' ? 'text-success' : timer.status === 'paused' ? 'text-warning' : 'text-ink-faint'"
      >
        <span
          class="size-1.5 rounded-full"
          :class="timer.status === 'running' ? 'animate-pulse bg-success' : timer.status === 'paused' ? 'bg-warning' : 'bg-ink-faint'"
          aria-hidden="true"
        />
        {{ statusLabel }}
      </span>
    </template>

    <div class="flex h-full flex-col">
      <p
        class="text-center font-mono text-4xl font-semibold tabular-nums tracking-tight sm:text-5xl"
        :class="timer.status === 'idle' ? 'text-ink-faint' : 'text-ink'"
        role="timer"
        :aria-label="`Elapsed ${formatDuration(elapsedMs / 1000)}`"
      >
        {{ formatClock(elapsedMs) }}
      </p>

      <div class="mt-5">
        <label :for="selectId" class="mb-1.5 block text-xs font-medium text-ink-muted">Topic</label>
        <select :id="selectId" v-model="selectedTopicId" class="field-input">
          <option v-if="!selectedTopicId" :value="null" disabled>Choose a topic</option>
          <optgroup v-for="group in groupedTopics" :key="group.month.number" :label="`Month ${group.month.number} · ${group.month.title}`">
            <option v-for="t in group.topics" :key="t.id" :value="t.id">
              {{ t.completedAt ? '✓ ' : '' }}W{{ t.week }} · {{ t.title }}
            </option>
          </optgroup>
        </select>
      </div>

      <div class="mt-4 flex flex-wrap gap-2">
        <AppButton v-if="timer.status === 'idle'" variant="primary" class="flex-1" :disabled="!selectedTopicId" @click="start">
          <Play /> Start
        </AppButton>
        <template v-else>
          <AppButton v-if="timer.status === 'running'" class="flex-1" @click="learning.pauseTimer()"><Pause /> Pause</AppButton>
          <AppButton v-else class="flex-1" @click="learning.resumeTimer()"><Play /> Resume</AppButton>
          <AppButton variant="primary" class="flex-1" @click="stop"><Square /> Stop &amp; save</AppButton>
        </template>
      </div>

      <div v-if="timer.status !== 'idle'" class="mt-2 text-right">
        <AppButton v-if="!confirmingDiscard" size="sm" variant="ghost" @click="confirmingDiscard = true"><Trash2 /> Discard</AppButton>
        <span v-else class="inline-flex items-center gap-2 text-xs text-ink-muted">
          Discard this session?
          <AppButton size="sm" variant="danger" @click="discard">Discard</AppButton>
          <AppButton size="sm" variant="ghost" @click="confirmingDiscard = false">Keep</AppButton>
        </span>
      </div>

      <p
        v-if="message"
        class="mt-3 text-xs"
        :class="message.tone === 'success' ? 'text-success' : 'text-red-300'"
        :role="message.tone === 'error' ? 'alert' : 'status'"
      >
        {{ message.text }}
      </p>

      <dl class="mt-auto grid grid-cols-2 gap-3 pt-5">
        <div class="rounded-lg border border-line bg-surface-2/40 p-3">
          <dt class="text-xs text-ink-muted">Today</dt>
          <dd class="mt-1 text-base font-semibold tabular-nums text-ink">{{ formatDuration(todayStudySeconds) }}</dd>
        </div>
        <div class="rounded-lg border border-line bg-surface-2/40 p-3">
          <dt class="text-xs text-ink-muted">This week</dt>
          <dd class="mt-1 text-base font-semibold tabular-nums text-ink">{{ formatDuration(weekStudySeconds) }}</dd>
        </div>
      </dl>
    </div>
  </BaseCard>
</template>
