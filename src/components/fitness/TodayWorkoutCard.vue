<script setup lang="ts">
import { Dumbbell, Footprints, Moon, Play, RotateCcw } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'
import AppBadge from '@/components/common/AppBadge.vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import CheckboxControl from '@/components/common/CheckboxControl.vue'
import { todayISO } from '@/composables/useNow'
import { RECOVERY_TIPS } from '@/data/workoutPlan'
import { useFitnessStore } from '@/stores/fitness'
import { formatDuration } from '@/utils/progress'
import ActiveWorkout from './ActiveWorkout.vue'

/** Today's training: start and log the planned workout, or the recovery / rest plan. */
const fitness = useFitnessStore()
const { todayPlan, todayTemplate, activeSession, todaySession, templates } = storeToRefs(fitness)


const notice = ref<string | null>(null)
const extraTemplateId = ref<string>(templates.value[0]?.id ?? '')

const finishedToday = computed(() => (todaySession.value?.status === 'completed' ? todaySession.value : null))
const recoveryDone = computed(() => fitness.isRecoveryDone(todayISO.value))

const description = computed(() => {
  if (activeSession.value) return 'Workout in progress — it is saved as you go'
  if (todayPlan.value.kind === 'workout') return finishedToday.value ? 'Done for today' : (todayTemplate.value?.focus ?? 'Gym day')
  const day = todayPlan.value.kind === 'recovery' ? 'Recovery day' : 'Rest day'
  return finishedToday.value ? `Extra workout on a ${day.toLowerCase()} · done` : `${day} · no gym`
})

function run(result: { ok: boolean; error?: string }, success: string | null = null): void {
  notice.value = result.ok ? success : (result.error ?? null)
}

function startPlanned(): void {
  run(fitness.startWorkout())
}

function startExtra(): void {
  run(fitness.startWorkout(extraTemplateId.value || null))
}

const summary = computed(() => {
  const s = finishedToday.value
  if (!s) return null
  const sets = s.exercises.flatMap((e) => e.sets).filter((x) => x.done).length
  return { duration: formatDuration(Math.round(s.activeMs / 1000)), exercises: `${s.exercises.filter((e) => e.completed).length}/${s.exercises.length}`, sets }
})
</script>

<template>
  <BaseCard :title="activeSession?.title ?? finishedToday?.title ?? todayPlan.title" :description="description">
    <template #actions>
      <AppBadge :tone="todayPlan.kind === 'workout' ? 'accent' : 'neutral'">
        <Dumbbell v-if="todayPlan.kind === 'workout'" />
        <Footprints v-else-if="todayPlan.kind === 'recovery'" />
        <Moon v-else />
        {{ todayPlan.kind === 'workout' ? 'Gym day' : todayPlan.kind === 'recovery' ? 'Recovery' : 'Rest' }}
      </AppBadge>
    </template>

    <p v-if="notice" class="mb-3 rounded-lg border border-line bg-surface-2/60 px-3 py-2 text-xs text-ink-muted" role="status">{{ notice }}</p>

    <!-- 1. A workout in progress (also one left unfinished from an earlier day) -->
    <ActiveWorkout v-if="activeSession" :session="activeSession" @notice="notice = $event" />

    <!-- 2. Finished today -->
    <div v-else-if="finishedToday && summary" class="space-y-3">
      <div class="grid grid-cols-3 gap-2 text-center">
        <div class="rounded-lg border border-success/25 bg-success/[0.05] p-3">
          <p class="text-lg font-semibold tabular-nums text-ink">{{ finishedToday.quick ? '—' : summary.duration }}</p>
          <p class="text-[11px] text-ink-faint">Duration</p>
        </div>
        <div class="rounded-lg border border-line bg-surface-2/40 p-3">
          <p class="text-lg font-semibold tabular-nums text-ink">{{ summary.exercises }}</p>
          <p class="text-[11px] text-ink-faint">Exercises</p>
        </div>
        <div class="rounded-lg border border-line bg-surface-2/40 p-3">
          <p class="text-lg font-semibold tabular-nums text-ink">{{ summary.sets }}</p>
          <p class="text-[11px] text-ink-faint">Sets logged</p>
        </div>
      </div>
      <p v-if="finishedToday.quick" class="text-xs text-ink-faint">Marked done without sets. Reopen it to log what you lifted.</p>
      <AppButton class="w-full sm:w-auto" @click="run(fitness.reopenWorkout(finishedToday.id))"><RotateCcw /> Reopen to edit</AppButton>
    </div>

    <!-- 3. Gym day, not started -->
    <div v-else-if="todayPlan.kind === 'workout'" class="space-y-3">
      <ol v-if="todayTemplate" class="divide-y divide-line rounded-lg border border-line">
        <li v-for="exercise in todayTemplate.exercises" :key="exercise.id" class="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
          <span class="min-w-0 truncate text-ink">{{ exercise.name }}</span>
          <span class="shrink-0 text-xs tabular-nums text-ink-faint">
            {{ exercise.kind === 'time' ? `${exercise.sets} × ${exercise.durationSec} s` : `${exercise.sets} × ${exercise.repMin}–${exercise.repMax}` }}
          </span>
        </li>
      </ol>
      <p class="text-xs text-ink-faint">No weights are prescribed. Each exercise shows what you lifted last time, so you can progress safely.</p>
      <AppButton variant="primary" class="h-12 w-full text-base" @click="startPlanned"><Play /> Start workout</AppButton>
      <AppButton variant="ghost" size="sm" class="w-full" @click="run(fitness.setTodayWorkoutDone(true), 'Marked done. Reopen it any time to add your sets.')">
        Already trained? Mark done without logging
      </AppButton>
    </div>

    <!-- 4. Recovery or rest day -->
    <div v-else class="space-y-3">
      <p class="text-sm text-ink-muted">{{ RECOVERY_TIPS[todayPlan.kind === 'recovery' ? 'recovery' : 'rest'] }}</p>
      <CheckboxControl
        v-if="todayPlan.kind === 'recovery'"
        :model-value="recoveryDone"
        label="Recovery activity done"
        class="flex min-h-12 items-center gap-3 rounded-lg border px-3 py-2 transition-colors"
        :class="recoveryDone ? 'border-success/25 bg-success/[0.05]' : 'border-line bg-surface-2/40 hover:border-line-strong'"
        @update:model-value="fitness.setRecoveryDone(todayISO, $event)"
      >
        <span class="text-sm text-ink">{{ todayPlan.title }} done</span>
      </CheckboxControl>
      <details class="group rounded-lg border border-line px-3 py-2 text-sm">
        <summary class="cursor-pointer text-ink-muted marker:text-ink-faint">Train anyway?</summary>
        <p class="mt-2 text-xs text-ink-faint">Extra workouts are recorded, but recovery days never lower your gym consistency.</p>
        <div class="mt-2 flex flex-col gap-2 sm:flex-row">
          <select v-model="extraTemplateId" class="field-input" aria-label="Workout to do">
            <option v-for="t in templates" :key="t.id" :value="t.id">{{ t.name }}</option>
          </select>
          <AppButton @click="startExtra"><Play /> Start</AppButton>
        </div>
      </details>
    </div>
  </BaseCard>
</template>
