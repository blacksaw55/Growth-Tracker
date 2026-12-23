<script setup lang="ts">
import { Check, History, Pencil, Plus, Trash2, X } from '@lucide/vue'
import { computed, ref } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import { formatSet } from '@/services/fitness'
import { useFitnessStore } from '@/stores/fitness'
import type { ExerciseSet, SessionExercise, WorkoutSession } from '@/types/fitness'
import { formatDayMonth, parseISODate } from '@/utils/date'

/** One exercise in a workout: target, last time's sets, and a row per set (kg × reps, or seconds). */
const props = defineProps<{ session: WorkoutSession; exercise: SessionExercise; index: number }>()
const emit = defineEmits<{ edit: []; remove: [] }>()

const fitness = useFitnessStore()
const error = ref<string | null>(null)

const previous = computed(() => fitness.previousFor(props.session, props.exercise.name))
const target = computed(() => {
  const ex = props.exercise
  return ex.kind === 'time' ? `${ex.targetSets} × ${ex.targetDurationSec} s` : `${ex.targetSets} × ${ex.repMin}–${ex.repMax} reps`
})
const doneSets = computed(() => props.exercise.sets.filter((s) => s.done).length)

function parse(value: string): number | null {
  if (value.trim() === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : NaN
}

function update(set: ExerciseSet, field: 'reps' | 'weightKg' | 'durationSec', raw: string): void {
  const value = parse(raw)
  const result = Number.isNaN(value) ? { ok: false as const, error: 'Enter a number.' } : fitness.updateSet(props.session.id, props.exercise.id, set.id, { [field]: value })
  error.value = result.ok ? null : result.error
}

function toggleDone(set: ExerciseSet): void {
  const result = fitness.updateSet(props.session.id, props.exercise.id, set.id, { done: !set.done })
  error.value = result.ok ? null : result.error
}
</script>

<template>
  <article
    class="rounded-lg border p-3 sm:p-4"
    :class="exercise.completed ? 'border-success/25 bg-success/[0.04]' : 'border-line bg-surface-2/40'"
  >
    <header class="flex items-start gap-3">
      <span
        class="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md border text-[11px] font-semibold tabular-nums"
        :class="exercise.completed ? 'border-success/40 bg-success/15 text-success' : 'border-line-strong text-ink-faint'"
      >
        <Check v-if="exercise.completed" class="size-3.5" aria-hidden="true" />
        <template v-else>{{ index + 1 }}</template>
      </span>
      <div class="min-w-0 flex-1">
        <h3 class="text-sm font-medium text-ink">{{ exercise.name }}</h3>
        <p class="text-xs text-ink-faint">Target {{ target }} · {{ doneSets }}/{{ exercise.sets.length }} sets done</p>
      </div>
      <div class="flex shrink-0 gap-1">
        <button type="button" class="rounded-md p-2 text-ink-faint hover:bg-surface-3 hover:text-ink" :aria-label="`Edit ${exercise.name}`" @click="emit('edit')">
          <Pencil class="size-4" />
        </button>
        <button type="button" class="rounded-md p-2 text-ink-faint hover:bg-surface-3 hover:text-red-300" :aria-label="`Remove ${exercise.name}`" @click="emit('remove')">
          <Trash2 class="size-4" />
        </button>
      </div>
    </header>

    <p class="mt-2 flex items-start gap-1.5 text-xs" :class="previous ? 'text-ink-muted' : 'text-ink-faint'">
      <History class="mt-px size-3.5 shrink-0" aria-hidden="true" />
      <span v-if="previous">
        Last time ({{ formatDayMonth(parseISODate(previous.date)) }}): {{ previous.sets.map(formatSet).join(', ') }}
        <span class="text-ink-faint">— add weight or reps only when all sets felt solid.</span>
      </span>
      <span v-else>No previous record — start light and note what you lift.</span>
    </p>

    <div class="mt-3 space-y-2">
      <div
        class="grid items-center gap-2 text-[11px] font-medium uppercase tracking-wide text-ink-faint"
        :class="exercise.kind === 'time' ? 'grid-cols-[2rem_1fr_3rem_2rem]' : 'grid-cols-[2rem_1fr_1fr_3rem_2rem]'"
        aria-hidden="true"
      >
        <span>Set</span>
        <template v-if="exercise.kind === 'time'"><span>Seconds</span></template>
        <template v-else><span>kg</span><span>Reps</span></template>
        <span class="text-center">Done</span>
        <span />
      </div>
      <div
        v-for="(set, i) in exercise.sets"
        :key="set.id"
        class="grid items-center gap-2"
        :class="exercise.kind === 'time' ? 'grid-cols-[2rem_1fr_3rem_2rem]' : 'grid-cols-[2rem_1fr_1fr_3rem_2rem]'"
      >
        <span class="text-sm tabular-nums text-ink-faint">{{ i + 1 }}</span>
        <input
          v-if="exercise.kind === 'time'"
          :value="set.durationSec ?? ''"
          type="number"
          inputmode="numeric"
          min="0"
          class="field-input h-10"
          :aria-label="`Set ${i + 1} seconds`"
          :placeholder="String(exercise.targetDurationSec)"
          @change="update(set, 'durationSec', ($event.target as HTMLInputElement).value)"
        />
        <template v-else>
          <input
            :value="set.weightKg ?? ''"
            type="number"
            inputmode="decimal"
            step="0.5"
            min="0"
            class="field-input h-10"
            :aria-label="`Set ${i + 1} weight in kg`"
            placeholder="kg"
            @change="update(set, 'weightKg', ($event.target as HTMLInputElement).value)"
          />
          <input
            :value="set.reps ?? ''"
            type="number"
            inputmode="numeric"
            min="0"
            class="field-input h-10"
            :aria-label="`Set ${i + 1} reps`"
            :placeholder="`${exercise.repMin}–${exercise.repMax}`"
            @change="update(set, 'reps', ($event.target as HTMLInputElement).value)"
          />
        </template>
        <button
          type="button"
          class="mx-auto flex size-10 items-center justify-center rounded-lg border transition-colors"
          :class="set.done ? 'border-accent bg-accent text-white' : 'border-line-strong bg-surface-2 text-transparent hover:border-ink-faint'"
          :aria-pressed="set.done"
          :aria-label="`Set ${i + 1} done`"
          @click="toggleDone(set)"
        >
          <Check class="size-4" :stroke-width="3" />
        </button>
        <button
          type="button"
          class="flex size-8 items-center justify-center rounded-md text-ink-faint hover:bg-surface-3 hover:text-red-300"
          :aria-label="`Remove set ${i + 1}`"
          @click="fitness.removeSet(session.id, exercise.id, set.id)"
        >
          <X class="size-4" />
        </button>
      </div>
    </div>

    <p v-if="error" class="mt-2 text-xs text-red-300" role="alert">{{ error }}</p>

    <div class="mt-3 flex flex-wrap items-center gap-2">
      <AppButton size="sm" variant="ghost" @click="fitness.addSet(session.id, exercise.id)"><Plus /> Add set</AppButton>
      <AppButton
        v-if="!exercise.completed"
        size="sm"
        variant="ghost"
        @click="fitness.setExerciseCompleted(session.id, exercise.id, true)"
      >
        <Check /> Mark exercise done
      </AppButton>
      <AppButton v-else size="sm" variant="ghost" @click="fitness.setExerciseCompleted(session.id, exercise.id, false)">Undo done</AppButton>
    </div>
  </article>
</template>
