<script setup lang="ts">
import { ChevronDown, Pencil, RotateCcw, SkipForward, Undo2 } from '@lucide/vue'
import { computed, ref, useId } from 'vue'
import AppBadge from '@/components/common/AppBadge.vue'
import AppButton from '@/components/common/AppButton.vue'
import CheckboxControl from '@/components/common/CheckboxControl.vue'
import { sumItems } from '@/services/nutrition'
import { todayISO } from '@/composables/useNow'
import { FOOD_LIMITS, useNutritionStore, type TodayMeal } from '@/stores/nutrition'
import { formatTime } from '@/utils/date'
import { formatAmount, formatItemNutrients, formatKcal, formatProtein } from '@/utils/nutritionFormat'

/** One of today's meals: tick it, skip it (optional meals), see amounts and how to prepare it, swap or edit. */
const props = defineProps<{ meal: TodayMeal }>()
const emit = defineEmits<{ edit: [] }>()

const nutrition = useNutritionStore()
const open = ref(false)
const detailsId = useId()
const error = ref<string | null>(null)

const done = computed(() => props.meal.status === 'done')
const skipped = computed(() => props.meal.status === 'skipped')
// Shown numbers: what was eaten when done, otherwise the plan (optional items like dates left out).
const totals = computed(() => sumItems(done.value ? props.meal.consumed : props.meal.items, done.value))
const note = computed(() => nutrition.today?.mealNotes[props.meal.slotId] ?? '')
const noteId = useId()

function run(result: { ok: boolean; error?: string }): void {
  error.value = result.ok ? null : (result.error ?? null)
}

function swap(event: Event): void {
  const id = (event.target as HTMLSelectElement).value
  if (id) run(nutrition.swapMeal(props.meal.slotId, id))
}
</script>

<template>
  <li
    class="rounded-lg border transition-colors"
    :class="done ? 'border-success/25 bg-success/[0.04]' : skipped ? 'border-line bg-surface-2/20 opacity-70' : 'border-line bg-surface-2/40'"
  >
    <div class="flex items-start gap-1">
      <CheckboxControl
        :model-value="done"
        :label="`${meal.label} eaten`"
        class="flex min-w-0 flex-1 items-start gap-3 py-3 pl-3"
        @update:model-value="run(nutrition.setMealCompleted(meal.slotId, $event))"
      >
        <span class="min-w-0 flex-1">
          <span class="flex flex-wrap items-baseline gap-x-2">
            <span class="text-sm font-medium" :class="done ? 'text-ink-muted' : 'text-ink'">{{ meal.label }}</span>
            <time class="text-xs tabular-nums text-ink-faint">{{ formatTime(meal.time) }}</time>
            <AppBadge v-if="meal.optional" tone="neutral">Optional</AppBadge>
            <AppBadge v-if="meal.edited" tone="accent">Edited</AppBadge>
            <AppBadge v-if="skipped" tone="neutral">Skipped</AppBadge>
          </span>
          <span class="mt-0.5 block text-xs leading-relaxed text-ink-muted">{{ meal.name }}</span>
          <span class="mt-1 block text-[11px] tabular-nums text-ink-faint">
            {{ formatKcal(totals) }} · {{ formatProtein(totals.proteinG) }} protein
            <template v-if="totals.estimatedItems"> · incl. your estimate</template>
            <template v-if="totals.unknownItems"> · +{{ totals.unknownItems }} not estimated</template>
            <template v-if="!done"> · planned</template>
          </span>
          <span v-if="note && !open" class="mt-1 block truncate text-[11px] italic text-ink-faint">“{{ note }}”</span>
        </span>
      </CheckboxControl>
      <button
        type="button"
        class="m-1.5 flex size-10 shrink-0 items-center justify-center rounded-md text-ink-faint hover:bg-surface-3 hover:text-ink"
        :aria-expanded="open"
        :aria-controls="detailsId"
        :aria-label="`${open ? 'Hide' : 'Show'} ${meal.label} details`"
        @click="open = !open"
      >
        <ChevronDown class="size-4 transition-transform" :class="{ 'rotate-180': open }" />
      </button>
    </div>

    <div v-if="open" :id="detailsId" class="space-y-3 border-t border-line px-3 py-3">
      <ul class="space-y-1 text-sm">
        <li v-for="item in meal.items" :key="item.id" class="flex flex-wrap justify-between gap-x-3">
          <span class="text-ink-muted">
            {{ item.name }} <span class="text-ink-faint">· {{ formatAmount(item) }}</span>
            <span v-if="item.optional" class="text-ink-faint"> (optional)</span>
          </span>
          <span class="text-xs tabular-nums text-ink-faint">{{ formatItemNutrients(item) }}</span>
        </li>
      </ul>
      <p v-if="meal.prep" class="rounded-md bg-surface-3/50 px-2.5 py-2 text-xs leading-relaxed text-ink-muted">{{ meal.prep }}</p>
      <p v-if="meal.pg" class="text-[11px] text-ink-faint">PG food varies. Roti and rice use typical values; dal and sabzi aren’t estimated unless you add your own estimate (Nutrition › PG food estimates).</p>

      <div>
        <label :for="noteId" class="mb-1 block text-[11px] font-medium text-ink-muted">Your note</label>
        <textarea
          :id="noteId"
          :value="note"
          rows="2"
          :maxlength="FOOD_LIMITS.note"
          class="field-input min-h-0 resize-y text-xs"
          placeholder="e.g. dal was watery, felt bloated, ate half"
          @input="run(nutrition.setMealNote(todayISO, meal.slotId, ($event.target as HTMLTextAreaElement).value))"
        />
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <AppButton size="sm" @click="emit('edit')"><Pencil /> {{ done ? 'Edit what I ate' : 'Change amounts' }}</AppButton>
        <AppButton v-if="meal.edited" size="sm" variant="ghost" @click="nutrition.resetMealItems(meal.slotId)"><RotateCcw /> Back to plan</AppButton>
        <AppButton v-if="meal.optional && !skipped && !done" size="sm" variant="ghost" @click="run(nutrition.setMealStatus(meal.slotId, 'skipped'))">
          <SkipForward /> Skip
        </AppButton>
        <AppButton v-if="skipped" size="sm" variant="ghost" @click="run(nutrition.setMealStatus(meal.slotId, 'pending'))"><Undo2 /> Undo skip</AppButton>
        <select v-if="meal.alternatives.length && !done" class="field-input h-8 w-auto py-0 text-xs" aria-label="Swap for another option" @change="swap">
          <option value="">Swap for…</option>
          <option v-for="alt in meal.alternatives" :key="alt.id" :value="alt.id">{{ alt.name }}</option>
        </select>
      </div>
      <p v-if="error" class="text-xs text-red-300" role="alert">{{ error }}</p>
    </div>
    <p v-else-if="error" class="px-3 pb-2 text-xs text-red-300" role="alert">{{ error }}</p>
  </li>
</template>
