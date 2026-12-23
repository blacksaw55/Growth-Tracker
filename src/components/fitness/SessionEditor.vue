<script setup lang="ts">
import { Plus } from '@lucide/vue'
import { computed, ref } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import { useFitnessStore } from '@/stores/fitness'
import type { ExerciseInput, SessionExercise, WorkoutSession } from '@/types/fitness'
import { Dumbbell } from '@lucide/vue'
import ExerciseFormDialog from './ExerciseFormDialog.vue'
import ExerciseLogger from './ExerciseLogger.vue'

/** Exercises, sets and notes of one workout — used while training and when editing history. */
const props = defineProps<{ session: WorkoutSession }>()
const fitness = useFitnessStore()

const editing = ref<SessionExercise | null>(null)
const adding = ref(false)
const removing = ref<SessionExercise | null>(null)

const dialogOpen = computed(() => adding.value || editing.value !== null)
const initial = computed<ExerciseInput | null>(() => {
  const ex = editing.value
  return ex ? { name: ex.name, kind: ex.kind, sets: ex.targetSets, repMin: ex.repMin, repMax: ex.repMax, durationSec: ex.targetDurationSec, notes: ex.notes } : null
})

function submit(input: ExerciseInput) {
  return editing.value
    ? fitness.updateSessionExercise(props.session.id, editing.value.id, input)
    : fitness.addSessionExercise(props.session.id, input)
}

function close(): void {
  adding.value = false
  editing.value = null
}

function confirmRemove(): void {
  if (removing.value) fitness.removeSessionExercise(props.session.id, removing.value.id)
  removing.value = null
}
</script>

<template>
  <div class="space-y-3">
    <ExerciseLogger
      v-for="(exercise, index) in session.exercises"
      :key="exercise.id"
      :session="session"
      :exercise="exercise"
      :index="index"
      @edit="editing = exercise"
      @remove="removing = exercise"
    />
    <EmptyState v-if="!session.exercises.length" :icon="Dumbbell" title="No exercises yet" description="Add the exercises you are doing today." />

    <AppButton class="w-full sm:w-auto" @click="adding = true"><Plus /> Add exercise</AppButton>

    <label class="block">
      <span class="mb-1.5 block text-xs font-medium text-ink-muted">Workout notes</span>
      <textarea
        :value="session.notes"
        rows="2"
        maxlength="500"
        class="field-input resize-y"
        placeholder="Energy, sleep, anything that hurt…"
        @change="fitness.setSessionNotes(session.id, ($event.target as HTMLTextAreaElement).value)"
      />
    </label>

    <ExerciseFormDialog
      :open="dialogOpen"
      :title="editing ? 'Edit exercise' : 'Add exercise'"
      :initial="initial"
      :submit="submit"
      @close="close"
    />
    <ConfirmDialog
      :open="removing !== null"
      title="Remove exercise?"
      :description="`${removing?.name ?? ''} and its logged sets will be removed from this workout. Your template is not changed.`"
      confirm-label="Remove"
      @confirm="confirmRemove"
      @close="removing = null"
    />
  </div>
</template>
