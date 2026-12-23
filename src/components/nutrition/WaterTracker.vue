<script setup lang="ts">
import { Check, Droplets, Pencil, Plus, Trash2, Undo2, X } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed, ref, useId } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import ProgressBar from '@/components/common/ProgressBar.vue'
import { formatWater } from '@/services/nutrition'
import { FOOD_LIMITS, useNutritionStore } from '@/stores/nutrition'
import { formatWeekdayShort, parseISODate } from '@/utils/date'

/**
 * Water for today: quick-add buttons, undo, corrections and this week's
 * history. `compact` (dashboard) shows only the progress and quick-add.
 */
withDefaults(defineProps<{ compact?: boolean }>(), { compact: false })

const nutrition = useNutritionStore()
const { waterToday, waterWeek, today } = storeToRefs(nutrition)
const customId = useId()
const custom = ref<number | ''>('')
const error = ref<string | null>(null)
const editing = ref<{ id: string; ml: number } | null>(null)

const entries = computed(() => [...(today.value?.water ?? [])].reverse())
const remaining = computed(() => Math.max(0, waterToday.value.targetMl - waterToday.value.totalMl))
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })

function run(result: { ok: boolean; error?: string }): boolean {
  error.value = result.ok ? null : (result.error ?? null)
  return result.ok
}

function addCustom(): void {
  if (custom.value === '') return
  if (run(nutrition.addWater(Number(custom.value)))) custom.value = ''
}

function saveEdit(): void {
  if (editing.value && run(nutrition.updateWater(editing.value.id, Number(editing.value.ml)))) editing.value = null
}
</script>

<template>
  <div class="space-y-3">
    <div>
      <p class="flex items-baseline justify-between gap-2 text-xs text-ink-muted">
        <span class="inline-flex items-center gap-1.5"><Droplets class="size-3.5 text-accent" aria-hidden="true" /> {{ compact ? 'Water' : 'Today' }}</span>
        <span class="tabular-nums text-ink-faint">target {{ formatWater(waterToday.targetMl) }}</span>
      </p>
      <p class="mt-1 text-xl font-semibold tabular-nums text-ink">
        {{ formatWater(waterToday.totalMl) }}
        <span class="text-sm font-normal text-ink-faint">· {{ waterToday.percent }}%</span>
      </p>
      <ProgressBar class="mt-2" :value="waterToday.percent" label="Water vs target" />
      <p class="mt-1.5 text-[11px] text-ink-faint">
        {{ remaining > 0 ? `${formatWater(remaining)} to go` : 'Target reached' }}
        <template v-if="waterToday.fromMealsMl"> · incl. {{ formatWater(waterToday.fromMealsMl) }} with meals (counted once)</template>
      </p>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <AppButton size="sm" class="h-10 sm:h-8" @click="run(nutrition.addWater(250))"><Plus /> 250 ml</AppButton>
      <AppButton size="sm" class="h-10 sm:h-8" @click="run(nutrition.addWater(500))"><Plus /> 500 ml</AppButton>
      <form v-if="!compact" class="flex items-center gap-1.5" @submit.prevent="addCustom">
        <label :for="customId" class="sr-only">Custom amount in ml</label>
        <input
          :id="customId"
          v-model="custom"
          type="number"
          inputmode="numeric"
          :min="FOOD_LIMITS.waterEntryMl.min"
          :max="FOOD_LIMITS.waterEntryMl.max"
          step="10"
          placeholder="ml"
          class="field-input h-10 w-24 sm:h-8"
        />
        <AppButton size="sm" type="submit" class="h-10 sm:h-8" :disabled="custom === ''">Add</AppButton>
      </form>
      <AppButton v-if="entries.length" size="sm" variant="ghost" class="h-10 sm:h-8" :aria-label="`Undo last water entry (${entries[0]?.ml} ml)`" @click="nutrition.undoLastWater()">
        <Undo2 /> Undo
      </AppButton>
    </div>
    <p v-if="error" class="text-xs text-red-300" role="alert">{{ error }}</p>

    <template v-if="!compact">
      <details v-if="entries.length" class="group rounded-md border border-line">
        <summary class="cursor-pointer list-none px-3 py-2 text-xs text-ink-muted hover:text-ink">
          Today’s entries ({{ entries.length }}) — correct or delete
        </summary>
        <ul class="divide-y divide-line border-t border-line">
          <li v-for="entry in entries" :key="entry.id" class="flex items-center gap-2 px-3 py-1.5 text-xs">
            <span class="w-16 shrink-0 tabular-nums text-ink-faint">{{ timeOf(entry.at) }}</span>
            <template v-if="editing?.id === entry.id">
              <input v-model.number="editing.ml" type="number" inputmode="numeric" class="field-input h-8 w-24" aria-label="Amount in ml" @keydown.enter.prevent="saveEdit" />
              <button type="button" class="rounded p-1.5 text-ink-faint hover:bg-surface-3 hover:text-ink" aria-label="Save amount" @click="saveEdit"><Check class="size-4" /></button>
              <button type="button" class="rounded p-1.5 text-ink-faint hover:bg-surface-3 hover:text-ink" aria-label="Cancel" @click="editing = null"><X class="size-4" /></button>
            </template>
            <template v-else>
              <span class="flex-1 tabular-nums text-ink">{{ entry.ml }} ml</span>
              <button type="button" class="rounded p-1.5 text-ink-faint hover:bg-surface-3 hover:text-ink" :aria-label="`Edit ${entry.ml} ml entry`" @click="editing = { id: entry.id, ml: entry.ml }"><Pencil class="size-3.5" /></button>
              <button type="button" class="rounded p-1.5 text-ink-faint hover:bg-surface-3 hover:text-red-300" :aria-label="`Delete ${entry.ml} ml entry`" @click="nutrition.removeWater(entry.id)"><Trash2 class="size-3.5" /></button>
            </template>
          </li>
        </ul>
      </details>

      <div>
        <p class="mb-1.5 text-[11px] text-ink-faint">This week</p>
        <ol class="grid grid-cols-7 gap-1">
          <li
            v-for="day in waterWeek"
            :key="day.date"
            class="rounded-md border px-1 py-1.5 text-center"
            :class="day.tracked && day.percent >= 100 ? 'border-success/30 bg-success/[0.06]' : 'border-line bg-surface-2/40'"
          >
            <span class="block text-[10px] text-ink-faint">{{ formatWeekdayShort(parseISODate(day.date)) }}</span>
            <span class="block text-[11px] tabular-nums text-ink">{{ day.tracked ? formatWater(day.totalMl).replace(' ', '') : '—' }}</span>
          </li>
        </ol>
        <p class="mt-1.5 text-[11px] text-ink-faint">Green = target reached. Water in a meal (e.g. the pre-workout glass) counts when you tick that meal — don’t add it again here.</p>
      </div>
    </template>
  </div>
</template>
