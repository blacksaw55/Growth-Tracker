<script setup lang="ts">
import { Flag, Pause, Play, Trash2 } from '@lucide/vue'
import { computed, ref } from 'vue'
import AppBadge from '@/components/common/AppBadge.vue'
import AppButton from '@/components/common/AppButton.vue'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import ProgressBar from '@/components/common/ProgressBar.vue'
import { todayISO } from '@/composables/useNow'
import { useTicker } from '@/composables/useTicker'
import { setCounts } from '@/services/fitness'
import { useFitnessStore } from '@/stores/fitness'
import type { WorkoutSession } from '@/types/fitness'
import { formatShortDate, parseISODate } from '@/utils/date'
import { formatClock, percent } from '@/utils/progress'
import SessionEditor from './SessionEditor.vue'

/** The workout in progress: live clock, pause/resume, set logging and finish. Survives a refresh. */
const props = defineProps<{ session: WorkoutSession }>()
/** Finishing unmounts this panel, so messages about the finish go to the parent. */
const emit = defineEmits<{ notice: [text: string] }>()
const fitness = useFitnessStore()
const now = useTicker()

const paused = computed(() => props.session.runningSince === null)
const clock = computed(() => formatClock(fitness.elapsedMs(props.session, now.value)))
const doneCount = computed(() => props.session.exercises.filter((e) => e.completed).length)
const fromEarlierDay = computed(() => props.session.date !== todayISO.value)

const discarding = ref(false)
const confirmingEmpty = ref(false)
const counts = computed(() => setCounts(props.session))
const emptyFinishText = computed(() =>
  counts.value.unticked
    ? `${counts.value.unticked} set${counts.value.unticked === 1 ? ' has' : 's have'} numbers but ${counts.value.unticked === 1 ? 'isn’t' : 'aren’t'} ticked done, so nothing counts as logged. Go back and tick ${counts.value.unticked === 1 ? 'it' : 'them'}, or finish anyway — the workout still counts as attended, with no sets or personal bests.`
    : 'No sets are logged. Finish anyway to count the workout as attended (no sets or personal bests are recorded), or go back and log what you did.',
)

/** Finishing with nothing logged asks first; a quick "done" from the dashboard is unaffected. */
function finish(force = false): void {
  if (!force && counts.value.logged === 0) {
    confirmingEmpty.value = true
    return
  }
  confirmingEmpty.value = false
  const result = fitness.finishWorkout(props.session.id)
  emit('notice', result.ok ? (counts.value.logged ? 'Workout saved. Nice work.' : 'Workout saved as attended, with no sets logged.') : result.error)
}

function discard(): void {
  fitness.deleteSession(props.session.id)
  discarding.value = false
}
</script>

<template>
  <div class="space-y-4">
    <div class="rounded-lg border border-accent/25 bg-accent/[0.06] p-3 sm:p-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="min-w-0">
          <p class="flex items-center gap-2 text-xs text-ink-muted">
            <span class="size-1.5 rounded-full" :class="paused ? 'bg-warning' : 'animate-pulse bg-accent'" aria-hidden="true" />
            {{ paused ? 'Paused' : 'In progress' }}
            <AppBadge v-if="fromEarlierDay" tone="warning">Started {{ formatShortDate(parseISODate(session.date)) }}</AppBadge>
          </p>
          <p class="mt-0.5 text-sm font-medium text-ink">{{ session.title }}</p>
        </div>
        <p class="font-mono text-3xl font-semibold tabular-nums text-ink" role="timer" aria-live="off">{{ clock }}</p>
      </div>
      <div class="mt-3 flex items-center gap-3">
        <ProgressBar class="flex-1" :value="percent(doneCount, session.exercises.length)" label="Exercises done" />
        <span class="text-xs tabular-nums text-ink-muted">{{ doneCount }}/{{ session.exercises.length }} exercises</span>
      </div>
      <div class="mt-4 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
        <AppButton v-if="paused" class="h-11 sm:h-9" @click="fitness.resumeWorkout(session.id)"><Play /> Resume</AppButton>
        <AppButton v-else class="h-11 sm:h-9" @click="fitness.pauseWorkout(session.id)"><Pause /> Pause</AppButton>
        <AppButton variant="primary" class="h-11 sm:h-9" @click="finish()"><Flag /> Finish workout</AppButton>
      </div>
      <p v-if="fromEarlierDay" class="mt-2 text-xs text-warning">This workout was started on an earlier day and still counts for that day. Finish or discard it.</p>
    </div>

    <SessionEditor :session="session" />

    <div class="flex justify-end">
      <AppButton size="sm" variant="ghost" @click="discarding = true"><Trash2 /> Discard workout</AppButton>
    </div>

    <ConfirmDialog
      :open="confirmingEmpty"
      title="Finish with no logged sets?"
      :description="emptyFinishText"
      confirm-label="Finish anyway"
      tone="primary"
      @confirm="finish(true)"
      @close="confirmingEmpty = false"
    />
    <ConfirmDialog
      :open="discarding"
      title="Discard this workout?"
      description="All sets logged in this workout will be deleted. This can’t be undone."
      confirm-label="Discard"
      @confirm="discard"
      @close="discarding = false"
    />
  </div>
</template>
