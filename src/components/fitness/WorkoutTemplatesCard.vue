<script setup lang="ts">
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import { useFitnessStore } from '@/stores/fitness'
import type { Exercise, ExerciseInput } from '@/types/fitness'
import ExerciseFormDialog from './ExerciseFormDialog.vue'

/** Edit the exercises of each workout. Logged workouts keep their own copy. */
const fitness = useFitnessStore()
const { templates } = storeToRefs(fitness)

const selectedId = ref(templates.value[0]?.id ?? '')
const selected = computed(() => templates.value.find((t) => t.id === selectedId.value) ?? templates.value[0] ?? null)

const editing = ref<Exercise | null>(null)
const adding = ref(false)
const removing = ref<Exercise | null>(null)
const initial = computed<ExerciseInput | null>(() => (editing.value ? { ...editing.value } : null))

function submit(input: ExerciseInput) {
  const id = selected.value?.id ?? ''
  return editing.value ? fitness.updateTemplateExercise(id, editing.value.id, input) : fitness.addTemplateExercise(id, input)
}

function close(): void {
  adding.value = false
  editing.value = null
}

function confirmRemove(): void {
  if (selected.value && removing.value) fitness.removeTemplateExercise(selected.value.id, removing.value.id)
  removing.value = null
}

const target = (ex: Exercise) => (ex.kind === 'time' ? `${ex.sets} × ${ex.durationSec} s` : `${ex.sets} × ${ex.repMin}–${ex.repMax}`)
</script>

<template>
  <div class="space-y-3">
    <div class="flex gap-1 overflow-x-auto rounded-lg border border-line bg-surface-2/40 p-1" role="tablist" aria-label="Workout templates">
      <button
        v-for="t in templates"
        :key="t.id"
        type="button"
        role="tab"
        :aria-selected="selected?.id === t.id"
        class="h-9 shrink-0 rounded-md px-3 text-sm transition-colors"
        :class="selected?.id === t.id ? 'bg-surface-3 text-ink' : 'text-ink-muted hover:text-ink'"
        @click="selectedId = t.id"
      >
        {{ t.name }}
      </button>
    </div>

    <template v-if="selected">
      <p class="text-xs text-ink-faint">{{ selected.focus }} · {{ selected.exercises.length }} exercises</p>
      <ol class="divide-y divide-line rounded-lg border border-line">
        <li v-for="(ex, i) in selected.exercises" :key="ex.id" class="flex items-center gap-2 px-3 py-2">
          <span class="w-5 text-xs tabular-nums text-ink-faint">{{ i + 1 }}</span>
          <span class="min-w-0 flex-1">
            <span class="block truncate text-sm text-ink">{{ ex.name }}</span>
            <span class="block text-xs text-ink-faint">{{ target(ex) }}{{ ex.notes ? ` · ${ex.notes}` : '' }}</span>
          </span>
          <span class="flex shrink-0">
            <button type="button" class="rounded-md p-2 text-ink-faint hover:bg-surface-3 hover:text-ink disabled:opacity-30" :disabled="i === 0" :aria-label="`Move ${ex.name} up`" @click="fitness.moveTemplateExercise(selected.id, ex.id, -1)"><ArrowUp class="size-4" /></button>
            <button type="button" class="rounded-md p-2 text-ink-faint hover:bg-surface-3 hover:text-ink disabled:opacity-30" :disabled="i === selected.exercises.length - 1" :aria-label="`Move ${ex.name} down`" @click="fitness.moveTemplateExercise(selected.id, ex.id, 1)"><ArrowDown class="size-4" /></button>
            <button type="button" class="rounded-md p-2 text-ink-faint hover:bg-surface-3 hover:text-ink" :aria-label="`Edit ${ex.name}`" @click="editing = ex"><Pencil class="size-4" /></button>
            <button type="button" class="rounded-md p-2 text-ink-faint hover:bg-surface-3 hover:text-red-300" :aria-label="`Remove ${ex.name}`" @click="removing = ex"><Trash2 class="size-4" /></button>
          </span>
        </li>
      </ol>
      <AppButton size="sm" @click="adding = true"><Plus /> Add exercise</AppButton>
      <p class="text-xs text-ink-faint">3 sets of 8–12 reps are starting defaults. Changes apply to future workouts only.</p>
    </template>

    <ExerciseFormDialog :open="adding || editing !== null" :title="editing ? 'Edit exercise' : `Add to ${selected?.name ?? 'workout'}`" :initial="initial" :submit="submit" @close="close" />
    <ConfirmDialog
      :open="removing !== null"
      title="Remove exercise from template?"
      :description="`${removing?.name ?? ''} will no longer be part of ${selected?.name ?? 'this workout'}. Past workouts keep their records.`"
      confirm-label="Remove"
      @confirm="confirmRemove"
      @close="removing = null"
    />
  </div>
</template>
