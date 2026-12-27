<script setup lang="ts">
import { Check } from '@lucide/vue'
import { ref, useId } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import { todayISO } from '@/composables/useNow'
import { WEIGHT_LIMITS } from '@/services/weight'
import { useWeightStore } from '@/stores/weight'

/** Log a weigh-in. One per date; logging today twice asks you to edit the existing one. */
const weight = useWeightStore()
const ids = { date: useId(), kg: useId(), note: useId() }

const date = ref(todayISO.value)
const kg = ref<number | ''>(weight.latest?.weightKg ?? '')
const note = ref('')
const message = ref<{ tone: 'success' | 'error'; text: string } | null>(null)

function save(): void {
  const existing = weight.entries.find((e) => e.date === date.value)
  const result = existing ? weight.updateEntry(existing.id, date.value, Number(kg.value), note.value || existing.note) : weight.addEntry(date.value, Number(kg.value), note.value)
  message.value = result.ok ? { tone: 'success', text: existing ? 'Updated that day’s weigh-in.' : 'Saved.' } : { tone: 'error', text: result.error }
  if (result.ok) note.value = ''
}
</script>

<template>
  <form class="space-y-3" novalidate @submit.prevent="save">
    <div class="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)_auto] sm:items-end">
      <label :for="ids.kg" class="block">
        <span class="mb-1.5 block text-xs font-medium text-ink-muted">Weight (kg)</span>
        <input :id="ids.kg" v-model.number="kg" type="number" inputmode="decimal" step="0.1" :min="WEIGHT_LIMITS.min" :max="WEIGHT_LIMITS.max" class="field-input h-11 text-base" placeholder="71.0" />
      </label>
      <label :for="ids.date" class="block">
        <span class="mb-1.5 block text-xs font-medium text-ink-muted">Date</span>
        <input :id="ids.date" v-model="date" type="date" :max="todayISO" class="field-input h-11" />
      </label>
      <label :for="ids.note" class="col-span-2 block sm:col-span-1">
        <span class="mb-1.5 block text-xs font-medium text-ink-muted">Note (optional)</span>
        <input :id="ids.note" v-model="note" maxlength="200" class="field-input h-11" placeholder="e.g. after a late dinner" />
      </label>
      <AppButton type="submit" variant="primary" class="col-span-2 h-11 sm:col-span-1"><Check /> Save weight</AppButton>
    </div>
    <p class="text-[11px] text-ink-faint">Weigh in the morning after the toilet and before breakfast, on the same scale, so days compare fairly.</p>
    <p v-if="message" class="text-xs" :class="message.tone === 'success' ? 'text-success' : 'text-red-300'" :role="message.tone === 'error' ? 'alert' : 'status'">{{ message.text }}</p>
  </form>
</template>
