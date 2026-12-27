<script setup lang="ts">
import { Plus, Trash2 } from '@lucide/vue'
import { computed, ref, useId, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseDialog from '@/components/common/BaseDialog.vue'
import { useLengthUnit } from '@/composables/useLengthUnit'
import { todayISO } from '@/composables/useNow'
import { BODY_PARTS, CUSTOM_PART } from '@/services/journey/fields'
import { convertLength } from '@/services/journey/measurements'
import { round3 } from '@/services/journey/fields'
import { useJourneyStore } from '@/stores/journey'
import type { BodyMeasurement, LengthUnit } from '@/types/journey'

const props = defineProps<{ open: boolean; entry: BodyMeasurement | null }>()
const emit = defineEmits<{ close: [] }>()
const journey = useJourneyStore()
const preferred = useLengthUnit()
const uid = useId()
const date = ref('')
const time = ref('')
const unit = ref<LengthUnit>('cm')
const values = ref<Record<string, number | ''>>({})
const custom = ref<{ name: string; value: number | '' }[]>([])
const conditions = ref('')
const notes = ref('')
const error = ref<string | null>(null)

watch(() => props.open, (open) => {
  if (!open) return
  const e = props.entry
  error.value = null
  date.value = e?.date ?? todayISO.value
  time.value = e?.time ?? ''
  unit.value = e?.unit ?? preferred.value
  values.value = Object.fromEntries(Object.entries(e?.values ?? {}).filter(([k]) => !k.startsWith(CUSTOM_PART)))
  custom.value = Object.entries(e?.values ?? {}).filter(([k]) => k.startsWith(CUSTOM_PART)).map(([k, value]) => ({ name: k.slice(CUSTOM_PART.length), value }))
  conditions.value = e?.conditions ?? ''
  notes.value = e?.notes ?? ''
}, { immediate: true })

/** Converts what is typed, so 40 never silently turns from cm into inches. */
function setUnit(next: LengthUnit): void {
  if (next === unit.value) return
  const to = (v: number | '') => (typeof v === 'number' ? round3(convertLength(v, unit.value, next)) : v)
  for (const k of Object.keys(values.value)) if (k !== 'bodyFat') values.value[k] = to(values.value[k]!)
  custom.value = custom.value.map((c) => ({ ...c, value: to(c.value) }))
  unit.value = next
}
const lastFor = computed(() => {
  const out: Record<string, string> = {}
  for (const m of journey.measurements) if (m.id !== props.entry?.id && m.date <= date.value) for (const [k, v] of Object.entries(m.values)) out[k] = k === 'bodyFat' ? `${v}` : String(Math.round(convertLength(v, m.unit, unit.value) * 10) / 10)
  return out
})
function save(): void {
  const all: Record<string, number> = {}
  for (const [k, v] of Object.entries(values.value)) if (typeof v === 'number') all[k] = v
  for (const c of custom.value) if (typeof c.value === 'number') {
    const key = CUSTOM_PART + c.name.trim()
    if (key in all) return void (error.value = `“${c.name.trim()}” is there twice.`)
    all[key] = c.value
  }
  const result = journey.saveMeasurement({ date: date.value, time: time.value || null, unit: unit.value, values: all, conditions: conditions.value, notes: notes.value }, props.entry?.id)
  if (!result.ok) return void (error.value = result.error)
  preferred.value = unit.value
  emit('close')
}
</script>

<template>
  <BaseDialog :open="open" size="lg" :title="entry ? 'Edit measurement' : 'Add measurement'" description="Fill in only what you measured. Empty fields stay unknown." @close="emit('close')">
    <form :id="`${uid}-form`" class="space-y-5" novalidate @submit.prevent="save">
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div><label :for="`${uid}-date`" class="mb-1 block text-xs text-ink-muted">Date</label><input :id="`${uid}-date`" v-model="date" type="date" :max="todayISO" class="field-input" /></div>
        <div><label :for="`${uid}-time`" class="mb-1 block text-xs text-ink-muted">Time (optional)</label><input :id="`${uid}-time`" v-model="time" type="time" class="field-input" /></div>
        <div><label :for="`${uid}-unit`" class="mb-1 block text-xs text-ink-muted">Unit</label><select :id="`${uid}-unit`" :value="unit" class="field-input" @change="setUnit(($event.target as HTMLSelectElement).value as LengthUnit)"><option value="cm">Centimetres</option><option value="in">Inches</option></select></div>
      </div>
      <details class="rounded-lg border border-line px-3 py-2 text-xs text-ink-muted">
        <summary class="cursor-pointer py-1 text-ink">How to measure</summary>
        <p class="mt-1">Measure at the same time of day, before eating or training, with the tape flat and snug but not tight. The same conditions matter more than the exact spot.</p>
        <dl class="mt-2 space-y-1.5 pb-1"><div v-for="p in BODY_PARTS" :key="p.key"><dt class="inline font-medium text-ink">{{ p.label }}: </dt><dd class="inline">{{ p.help }}</dd></div></dl>
      </details>
      <div class="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:grid-cols-3">
        <div v-for="p in BODY_PARTS" :key="p.key">
          <label :for="`${uid}-${p.key}`" class="mb-1 block text-xs text-ink-muted">{{ p.label }} ({{ p.key === 'bodyFat' ? '%' : unit }})</label>
          <input :id="`${uid}-${p.key}`" v-model="values[p.key]" type="number" inputmode="decimal" step="any" min="0" class="field-input" :placeholder="lastFor[p.key] ? `last ${lastFor[p.key]}` : ''" />
        </div>
      </div>
      <div class="space-y-2">
        <div v-for="(c, i) in custom" :key="i" class="flex items-end gap-2">
          <div class="min-w-0 flex-1"><label :for="`${uid}-cn-${i}`" class="mb-1 block text-xs text-ink-muted">Name</label><input :id="`${uid}-cn-${i}`" v-model="c.name" maxlength="40" class="field-input" /></div>
          <div class="w-28"><label :for="`${uid}-cv-${i}`" class="mb-1 block text-xs text-ink-muted">Value ({{ unit }})</label><input :id="`${uid}-cv-${i}`" v-model="c.value" type="number" inputmode="decimal" step="any" min="0" class="field-input" /></div>
          <AppButton variant="ghost" class="size-10 shrink-0 px-0!" :aria-label="`Remove ${c.name || 'custom measurement'}`" @click="custom.splice(i, 1)"><Trash2 /></AppButton>
        </div>
        <AppButton size="sm" @click="custom.push({ name: '', value: '' })"><Plus /> Your own measurement</AppButton>
      </div>
      <div><label :for="`${uid}-cond`" class="mb-1 block text-xs text-ink-muted">Conditions (optional)</label><input :id="`${uid}-cond`" v-model="conditions" maxlength="300" class="field-input" placeholder="Morning, before breakfast, relaxed" /></div>
      <div><label :for="`${uid}-notes`" class="mb-1 block text-xs text-ink-muted">Private notes (optional)</label><textarea :id="`${uid}-notes`" v-model="notes" rows="2" maxlength="1000" class="field-input" /></div>
      <p v-if="error" class="text-sm text-red-300" role="alert">{{ error }}</p>
    </form>
    <template #footer><AppButton variant="ghost" @click="emit('close')">Cancel</AppButton><AppButton variant="primary" type="submit" :form="`${uid}-form`">Save measurement</AppButton></template>
  </BaseDialog>
</template>
