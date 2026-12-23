<script setup lang="ts">
import { NotebookPen } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed, ref, useId, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import { todayISO } from '@/composables/useNow'
import { FOOD_LIMITS, useNutritionStore } from '@/stores/nutrition'
import type { DayNotes } from '@/types/nutrition'
import { formatShortDate, parseISODate } from '@/utils/date'

/** Daily digestion and food-availability notes (kept per date), and every earlier note. */
const nutrition = useNutritionStore()
const { editableNoteDates, notesHistory } = storeToRefs(nutrition)

const date = ref(todayISO.value)
watch(todayISO, (next) => (date.value = next))
const day = computed(() => nutrition.dayFor(date.value))
const ids = { date: useId(), digestion: useId(), availability: useId() }
const error = ref<string | null>(null)
const shown = ref(10)

const dateOptions = computed(() => [...new Set([todayISO.value, ...editableNoteDates.value])])
const label = (iso: string) => (iso === todayISO.value ? 'Today' : formatShortDate(parseISODate(iso)))
const earlier = computed(() => notesHistory.value.filter((d) => d.date !== date.value))

function write(field: keyof DayNotes, event: Event): void {
  const result = nutrition.setDayNote(date.value, field, (event.target as HTMLTextAreaElement).value)
  error.value = result.ok ? null : result.error
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-end gap-3">
      <div>
        <label :for="ids.date" class="mb-1 block text-xs font-medium text-ink-muted">Notes for</label>
        <select :id="ids.date" v-model="date" class="field-input h-9 w-auto">
          <option v-for="d in dateOptions" :key="d" :value="d">{{ label(d) }}</option>
        </select>
      </div>
      <p class="pb-2 text-[11px] text-ink-faint">Saved as you type. You can still add notes for the last {{ FOOD_LIMITS.noteEditDays }} days.</p>
    </div>

    <div class="grid gap-3 sm:grid-cols-2">
      <div>
        <label :for="ids.digestion" class="mb-1 block text-xs font-medium text-ink-muted">Digestion</label>
        <textarea
          :id="ids.digestion"
          :value="day?.notes.digestion ?? ''"
          rows="3"
          :maxlength="FOOD_LIMITS.note"
          class="field-input resize-y"
          placeholder="e.g. bloated after soya, fine otherwise"
          @input="write('digestion', $event)"
        />
      </div>
      <div>
        <label :for="ids.availability" class="mb-1 block text-xs font-medium text-ink-muted">Food availability</label>
        <textarea
          :id="ids.availability"
          :value="day?.notes.availability ?? ''"
          rows="3"
          :maxlength="FOOD_LIMITS.note"
          class="field-input resize-y"
          placeholder="e.g. PG served rajma, no paneer in the shop"
          @input="write('availability', $event)"
        />
      </div>
    </div>
    <p v-if="error" class="text-xs text-red-300" role="alert">{{ error }}</p>

    <div>
      <h3 class="mb-2 text-xs font-medium text-ink-muted">Earlier notes</h3>
      <EmptyState v-if="!earlier.length" :icon="NotebookPen" title="No earlier notes yet" description="Day and meal notes you write are kept here by date." />
      <ol v-else class="space-y-2">
        <li v-for="entry in earlier.slice(0, shown)" :key="entry.date" class="rounded-lg border border-line bg-surface-2/40 px-3 py-2.5 text-xs">
          <p class="mb-1 font-medium text-ink">{{ formatShortDate(parseISODate(entry.date)) }}</p>
          <p v-if="entry.digestion" class="text-ink-muted"><span class="text-ink-faint">Digestion:</span> {{ entry.digestion }}</p>
          <p v-if="entry.availability" class="text-ink-muted"><span class="text-ink-faint">Availability:</span> {{ entry.availability }}</p>
          <p v-for="meal in entry.meals" :key="meal.slotId" class="text-ink-muted">
            <span class="text-ink-faint">{{ meal.label }} ({{ meal.name }}):</span> {{ meal.note }}
          </p>
        </li>
      </ol>
      <AppButton v-if="earlier.length > shown" size="sm" variant="ghost" class="mt-2" @click="shown += 20">Show older notes</AppButton>
    </div>
  </div>
</template>
