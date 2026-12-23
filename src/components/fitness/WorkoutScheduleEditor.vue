<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { ref } from 'vue'
import { useFitnessStore } from '@/stores/fitness'
import type { DayKind, ScheduleDay } from '@/types/fitness'
import { weekdayName } from '@/utils/date'

/**
 * The editable weekly plan: each weekday is a workout (with its template),
 * recovery or rest. Today follows changes until you log a workout; past days
 * keep the plan they had.
 */
const fitness = useFitnessStore()
const { schedule, templates } = storeToRefs(fitness)
const error = ref<string | null>(null)

const KIND_LABEL: Record<DayKind, string> = { workout: 'Workout', recovery: 'Recovery', rest: 'Rest' }

function setKind(day: ScheduleDay, kind: DayKind): void {
  const templateId = kind === 'workout' ? (day.templateId ?? templates.value[0]?.id ?? null) : null
  const title = kind === 'recovery' ? (day.kind === 'recovery' ? day.title : 'Recovery & walking') : kind === 'rest' ? 'Rest' : ''
  const result = fitness.setScheduleDay(day.weekday, { kind, templateId, title })
  error.value = result.ok ? null : result.error
}

function setTemplate(day: ScheduleDay, templateId: string): void {
  const result = fitness.setScheduleDay(day.weekday, { kind: 'workout', templateId, title: '' })
  error.value = result.ok ? null : result.error
}

function setTitle(day: ScheduleDay, title: string): void {
  fitness.setScheduleDay(day.weekday, { kind: day.kind, templateId: day.templateId, title })
}
</script>

<template>
  <div>
    <ul class="divide-y divide-line rounded-lg border border-line">
      <li v-for="day in schedule" :key="day.id" class="grid gap-2 px-3 py-3 sm:grid-cols-[7rem_10rem_1fr] sm:items-center">
        <span class="text-sm font-medium text-ink">{{ weekdayName(day.weekday) }}</span>
        <select
          :value="day.kind"
          class="field-input"
          :aria-label="`${weekdayName(day.weekday)}: type of day`"
          @change="setKind(day, ($event.target as HTMLSelectElement).value as DayKind)"
        >
          <option v-for="(label, kind) in KIND_LABEL" :key="kind" :value="kind">{{ label }}</option>
        </select>
        <select
          v-if="day.kind === 'workout'"
          :value="day.templateId ?? ''"
          class="field-input"
          :aria-label="`${weekdayName(day.weekday)}: workout`"
          @change="setTemplate(day, ($event.target as HTMLSelectElement).value)"
        >
          <option v-for="t in templates" :key="t.id" :value="t.id">{{ t.name }}</option>
        </select>
        <input
          v-else
          :value="day.title"
          class="field-input"
          maxlength="60"
          :aria-label="`${weekdayName(day.weekday)}: activity`"
          @change="setTitle(day, ($event.target as HTMLInputElement).value)"
        />
      </li>
    </ul>
    <p v-if="error" class="mt-2 text-sm text-red-300" role="alert">{{ error }}</p>
    <p class="mt-2 text-xs text-ink-faint">Recovery and rest days never count against your gym consistency. Changes apply from today; past days keep their plan.</p>
  </div>
</template>
