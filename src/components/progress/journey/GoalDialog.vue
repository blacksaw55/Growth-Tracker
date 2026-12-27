<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseDialog from '@/components/common/BaseDialog.vue'
import { exerciseKey } from '@/services/fitness'
import { AREA_LABELS, BODY_PARTS, GOAL_IDEAS, KIND_LABELS, measureInfo, MEASURES } from '@/services/journey/fields'
import { targetOn } from '@/services/journey/goals'
import { useFitnessStore } from '@/stores/fitness'
import { useJourneyStore, type GoalInput } from '@/stores/journey'
import { usePreferencesStore } from '@/stores/preferences'
import { todayISO } from '@/composables/useNow'
import type { ChallengeGoal, GoalArea, GoalKind } from '@/types/journey'

const props = defineProps<{ open: boolean; goal: ChallengeGoal | null }>()
const emit = defineEmits<{ close: [] }>()
const journey = useJourneyStore()
const fitness = useFitnessStore()
const preferences = usePreferencesStore()

type Draft = Omit<GoalInput, 'startValue' | 'target' | 'targetMax' | 'deadline'> & { startValue: number | ''; target: number | ''; targetMax: number | ''; deadline: string }
const blank = (): Draft => ({ area: 'personal', kind: 'increase', measure: 'manual', ref: '', title: '', description: '', unit: '', startValue: '', startIsManual: false, startDate: preferences.challenge.startDate <= todayISO.value ? preferences.challenge.startDate : todayISO.value, priority: 'medium', notes: '', target: '', targetMax: '', deadline: preferences.challenge.endDate })
const draft = ref<Draft>(blank())
const error = ref<string | null>(null)
const id = useId()
watch(() => props.open, (open) => {
  if (!open) return
  error.value = null
  const g = props.goal
  if (!g) return void (draft.value = blank())
  const t = targetOn(g, todayISO.value)
  draft.value = { area: g.area, kind: g.kind, measure: g.measure, ref: g.ref, title: g.title, description: g.description, unit: g.unit, startValue: g.startValue ?? '', startIsManual: g.startIsManual, startDate: g.startDate, priority: g.priority, notes: g.notes, target: t.target ?? '', targetMax: t.targetMax ?? '', deadline: t.deadline ?? '' }
}, { immediate: true })

const measures = computed(() => MEASURES.filter((m) => m.areas.includes(draft.value.area)))
const kinds = computed(() => measureInfo(draft.value.measure).kinds)
const numeric = computed(() => draft.value.kind !== 'complete' && draft.value.kind !== 'milestone')
const exercises = computed(() => {
  const names = new Map<string, string>()
  for (const s of fitness.sessions) for (const e of s.exercises) names.set(exerciseKey(e.name), e.name)
  for (const t of fitness.templates) for (const e of t.exercises) if (!names.has(exerciseKey(e.name))) names.set(exerciseKey(e.name), e.name)
  return [...names.values()].sort((a, b) => a.localeCompare(b))
})
function pickIdea(event: Event): void {
  const idea = GOAL_IDEAS[Number((event.target as HTMLSelectElement).value)]
  if (idea) draft.value = { ...draft.value, ...idea, ref: '', target: idea.target ?? '', startValue: idea.startValue ?? '' }
}
function setArea(area: GoalArea): void {
  draft.value.area = area
  if (!measures.value.some((m) => m.id === draft.value.measure)) setMeasure('manual')
}
function setMeasure(measure: string): void {
  const info = measureInfo(measure as never)
  Object.assign(draft.value, { measure: info.id, unit: info.unit, ref: '' })
  if (!info.kinds.includes(draft.value.kind)) draft.value.kind = info.kinds[0] as GoalKind
}
const num = (v: number | '') => (v === '' || v === null ? null : Number(v))
function save(): void {
  const d = draft.value
  const unit = d.measure === 'measurement' && d.ref === 'bodyFat' ? '%' : d.unit
  const result = journey.saveGoal({ ...d, unit, startValue: num(d.startValue), startIsManual: num(d.startValue) !== null, target: num(d.target), targetMax: num(d.targetMax), deadline: d.deadline || null }, props.goal?.id)
  if (!result.ok) return void (error.value = result.error)
  emit('close')
}
</script>

<template>
  <BaseDialog :open="open" size="lg" :title="goal ? 'Edit goal' : 'New goal'" :description="goal ? 'A new target applies from today. The original one is kept.' : undefined" @close="emit('close')">
    <form :id="`${id}-form`" class="grid gap-4 sm:grid-cols-2" novalidate @submit.prevent="save">
      <div v-if="!goal" class="sm:col-span-2">
        <label :for="`${id}-idea`" class="mb-1 block text-xs text-ink-muted">Start from an idea (optional)</label>
        <select :id="`${id}-idea`" class="field-input" @change="pickIdea"><option value="">Write my own</option><option v-for="(i, n) in GOAL_IDEAS" :key="i.title" :value="n">{{ AREA_LABELS[i.area] }}: {{ i.title }}</option></select>
      </div>
      <div class="sm:col-span-2"><label :for="`${id}-title`" class="mb-1 block text-xs text-ink-muted">Goal</label><input :id="`${id}-title`" v-model="draft.title" class="field-input" maxlength="120" required /></div>
      <div>
        <label :for="`${id}-area`" class="mb-1 block text-xs text-ink-muted">Area</label>
        <select :id="`${id}-area`" class="field-input" :value="draft.area" @change="setArea(($event.target as HTMLSelectElement).value as GoalArea)"><option v-for="(l, a) in AREA_LABELS" :key="a" :value="a" :disabled="!!goal && !measureInfo(goal.measure).areas.includes(a)">{{ l }}</option></select>
      </div>
      <div>
        <label :for="`${id}-measure`" class="mb-1 block text-xs text-ink-muted">Measured by</label>
        <select :id="`${id}-measure`" class="field-input" :value="draft.measure" :disabled="!!goal" @change="setMeasure(($event.target as HTMLSelectElement).value)"><option v-for="m in measures" :key="m.id" :value="m.id">{{ m.label }}</option></select>
      </div>
      <div v-if="measureInfo(draft.measure).ref" class="sm:col-span-2">
        <label :for="`${id}-ref`" class="mb-1 block text-xs text-ink-muted">{{ draft.measure === 'strength' ? 'Exercise' : 'Body part' }}</label>
        <select :id="`${id}-ref`" v-model="draft.ref" class="field-input" :disabled="!!goal">
          <option value="">Choose…</option>
          <template v-if="draft.measure === 'strength'"><option v-for="e in exercises" :key="e" :value="e">{{ e }}</option></template>
          <template v-else><option v-for="p in BODY_PARTS" :key="p.key" :value="p.key">{{ p.label }}</option></template>
        </select>
      </div>
      <div class="sm:col-span-2">
        <label :for="`${id}-kind`" class="mb-1 block text-xs text-ink-muted">Type</label>
        <select :id="`${id}-kind`" v-model="draft.kind" class="field-input" :disabled="!!goal"><option v-for="k in kinds" :key="k" :value="k">{{ KIND_LABELS[k] }}</option></select>
      </div>
      <template v-if="numeric">
        <div v-if="draft.kind !== 'consistency'">
          <label :for="`${id}-start`" class="mb-1 block text-xs text-ink-muted">Starting value (leave empty if you don’t know)</label>
          <input :id="`${id}-start`" v-model="draft.startValue" type="number" inputmode="decimal" step="any" class="field-input" />
        </div>
        <div>
          <label :for="`${id}-target`" class="mb-1 block text-xs text-ink-muted">{{ draft.kind === 'range' ? 'Lowest value' : draft.kind === 'consistency' ? 'Number of days' : 'Target' }}</label>
          <input :id="`${id}-target`" v-model="draft.target" type="number" inputmode="decimal" step="any" class="field-input" />
        </div>
        <div v-if="draft.kind === 'range'"><label :for="`${id}-max`" class="mb-1 block text-xs text-ink-muted">Highest value</label><input :id="`${id}-max`" v-model="draft.targetMax" type="number" inputmode="decimal" step="any" class="field-input" /></div>
        <div v-if="draft.measure === 'measurement' && draft.ref !== 'bodyFat'"><label :for="`${id}-lu`" class="mb-1 block text-xs text-ink-muted">Unit</label><select :id="`${id}-lu`" v-model="draft.unit" class="field-input" :disabled="!!goal"><option value="cm">cm</option><option value="in">inches</option></select></div>
        <div v-else-if="draft.measure === 'manual' && draft.kind !== 'consistency'"><label :for="`${id}-unit`" class="mb-1 block text-xs text-ink-muted">Unit (optional)</label><input :id="`${id}-unit`" v-model="draft.unit" class="field-input" maxlength="20" placeholder="projects, km, %" /></div>
      </template>
      <div><label :for="`${id}-from`" class="mb-1 block text-xs text-ink-muted">Counts from</label><input :id="`${id}-from`" v-model="draft.startDate" type="date" class="field-input" :disabled="!!goal" /></div>
      <div><label :for="`${id}-due`" class="mb-1 block text-xs text-ink-muted">Deadline (optional)</label><input :id="`${id}-due`" v-model="draft.deadline" type="date" class="field-input" :min="draft.startDate" /></div>
      <div><label :for="`${id}-prio`" class="mb-1 block text-xs text-ink-muted">Priority</label><select :id="`${id}-prio`" v-model="draft.priority" class="field-input"><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></div>
      <div class="sm:col-span-2"><label :for="`${id}-desc`" class="mb-1 block text-xs text-ink-muted">Description (optional)</label><textarea :id="`${id}-desc`" v-model="draft.description" rows="2" class="field-input" maxlength="1000" /></div>
      <div class="sm:col-span-2"><label :for="`${id}-notes`" class="mb-1 block text-xs text-ink-muted">Private notes (optional)</label><textarea :id="`${id}-notes`" v-model="draft.notes" rows="2" class="field-input" maxlength="2000" /></div>
      <p v-if="error" class="text-sm text-red-300 sm:col-span-2" role="alert">{{ error }}</p>
    </form>
    <template #footer><AppButton variant="ghost" @click="emit('close')">Cancel</AppButton><AppButton variant="primary" type="submit" :form="`${id}-form`">Save goal</AppButton></template>
  </BaseDialog>
</template>
