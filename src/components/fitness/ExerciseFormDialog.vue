<script setup lang="ts">
import { reactive, ref, useId, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseDialog from '@/components/common/BaseDialog.vue'
import { EXERCISE_LIMITS } from '@/stores/fitness'
import type { ActionResult } from '@/types/common'
import type { ExerciseInput } from '@/types/fitness'

/** Add or edit an exercise (in a template or in one workout). The parent saves it. */
const props = defineProps<{
  open: boolean
  title: string
  initial: ExerciseInput | null
  submit: (input: ExerciseInput) => ActionResult
}>()
const emit = defineEmits<{ close: [] }>()

const blank = (): ExerciseInput => ({ name: '', kind: 'reps', sets: 3, repMin: 8, repMax: 12, durationSec: 30, notes: '' })
const form = reactive<ExerciseInput>(blank())
const error = ref<string | null>(null)
const formId = useId()

watch(
  () => props.open,
  (open) => {
    if (!open) return
    Object.assign(form, blank(), props.initial ?? {})
    if (form.kind === 'time' && !form.durationSec) form.durationSec = 30
    if (form.kind === 'reps' && !form.repMax) Object.assign(form, { repMin: 8, repMax: 12 })
    error.value = null
  },
  { immediate: true },
)

function save(): void {
  const result = props.submit({ ...form, sets: Number(form.sets), repMin: Number(form.repMin), repMax: Number(form.repMax), durationSec: Number(form.durationSec) })
  if (!result.ok) {
    error.value = result.error
    return
  }
  emit('close')
}
</script>

<template>
  <BaseDialog :open="open" :title="title" description="Targets are starting points — log what you actually do." @close="emit('close')">
    <form :id="formId" class="grid gap-4 sm:grid-cols-2" novalidate @submit.prevent="save">
      <label class="block sm:col-span-2">
        <span class="mb-1.5 block text-xs font-medium text-ink-muted">Exercise</span>
        <input v-model="form.name" class="field-input" :maxlength="EXERCISE_LIMITS.name" placeholder="e.g. Incline dumbbell press" required />
      </label>
      <fieldset class="sm:col-span-2">
        <legend class="mb-1.5 text-xs font-medium text-ink-muted">Tracked by</legend>
        <div class="grid grid-cols-2 gap-2">
          <label
            v-for="kind in (['reps', 'time'] as const)"
            :key="kind"
            class="flex h-10 cursor-pointer items-center justify-center rounded-lg border text-sm transition-colors"
            :class="form.kind === kind ? 'border-accent/50 bg-accent/10 text-ink' : 'border-line-strong bg-surface-2 text-ink-muted hover:border-ink-faint'"
          >
            <input v-model="form.kind" type="radio" :value="kind" class="sr-only" />
            {{ kind === 'reps' ? 'Reps & weight' : 'Time (e.g. plank)' }}
          </label>
        </div>
      </fieldset>
      <label class="block">
        <span class="mb-1.5 block text-xs font-medium text-ink-muted">Sets</span>
        <input v-model.number="form.sets" type="number" inputmode="numeric" class="field-input" :min="EXERCISE_LIMITS.sets.min" :max="EXERCISE_LIMITS.sets.max" />
      </label>
      <div v-if="form.kind === 'reps'" class="grid grid-cols-2 gap-2">
        <label class="block">
          <span class="mb-1.5 block text-xs font-medium text-ink-muted">Reps from</span>
          <input v-model.number="form.repMin" type="number" inputmode="numeric" class="field-input" min="1" max="50" />
        </label>
        <label class="block">
          <span class="mb-1.5 block text-xs font-medium text-ink-muted">to</span>
          <input v-model.number="form.repMax" type="number" inputmode="numeric" class="field-input" min="1" max="50" />
        </label>
      </div>
      <label v-else class="block">
        <span class="mb-1.5 block text-xs font-medium text-ink-muted">Hold per set (seconds)</span>
        <input v-model.number="form.durationSec" type="number" inputmode="numeric" class="field-input" min="5" max="600" />
      </label>
      <label class="block sm:col-span-2">
        <span class="mb-1.5 block text-xs font-medium text-ink-muted">Notes (optional)</span>
        <input v-model="form.notes" class="field-input" maxlength="500" placeholder="Seat height, grip, cues…" />
      </label>
      <p v-if="error" class="text-sm text-red-300 sm:col-span-2" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <AppButton variant="ghost" @click="emit('close')">Cancel</AppButton>
      <AppButton variant="primary" type="submit" :form="formId">Save exercise</AppButton>
    </template>
  </BaseDialog>
</template>
