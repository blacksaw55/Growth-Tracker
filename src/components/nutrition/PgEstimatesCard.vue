<script setup lang="ts">
import { Save } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { reactive, ref, watch } from 'vue'
import AppBadge from '@/components/common/AppBadge.vue'
import AppButton from '@/components/common/AppButton.vue'
import { FOOD_LIMITS, useNutritionStore } from '@/stores/nutrition'
import { formatPer } from '@/utils/nutritionFormat'

/**
 * Optional: your own estimate per PG portion (e.g. one bowl of dal). Without
 * one, dal and sabzi stay "not estimated" and are left out of the totals.
 */
const nutrition = useNutritionStore()
const { pgFoods } = storeToRefs(nutrition)

type Draft = { kcal: number | ''; proteinG: number | '' }
const drafts = reactive<Record<string, Draft>>({})
const messages = ref<Record<string, { ok: boolean; text: string }>>({})

watch(
  pgFoods,
  (foods) => {
    // Only fill rows not being edited, so saving one food never wipes what you typed in another.
    for (const { reference, estimate } of foods) drafts[reference.id] ??= { kcal: estimate?.kcal ?? '', proteinG: estimate?.proteinG ?? '' }
  },
  { immediate: true },
)

const refValue = (n: number | null, unit: string) => (n === null ? 'not estimated' : `${n}${unit}`)

function save(id: string, clear = false): void {
  const d = drafts[id]
  if (!d) return
  const result = nutrition.setPgEstimate(id, clear ? { kcal: null, proteinG: null } : { kcal: d.kcal === '' ? null : Number(d.kcal), proteinG: d.proteinG === '' ? null : Number(d.proteinG) })
  if (result.ok && clear) drafts[id] = { kcal: '', proteinG: '' }
  messages.value = { ...messages.value, [id]: result.ok ? { ok: true, text: clear ? 'Cleared — back to the reference value.' : 'Saved. Used for today’s meals and from now on.' } : { ok: false, text: result.error } }
}
</script>

<template>
  <div class="space-y-3">
    <p class="text-xs leading-relaxed text-ink-muted">
      PG recipes and portions are unknown, so dal and sabzi are <strong class="font-medium text-ink">not estimated</strong> by default and left out of your totals.
      If you have a rough idea (e.g. a bowl of dal ≈ 150 kcal, 7 g protein), add it here. Totals then mark these items as <strong class="font-medium text-ink">your estimate</strong>.
      Past days keep the values they were logged with.
    </p>
    <ul class="space-y-2">
      <li v-for="{ reference, estimate } in pgFoods" :key="reference.id" class="rounded-lg border border-line bg-surface-2/40 p-3">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <p class="text-sm text-ink">
            {{ reference.name }}
            <AppBadge v-if="estimate" tone="accent" class="ml-1">Your estimate</AppBadge>
            <AppBadge v-else-if="reference.kcal === null" tone="neutral" class="ml-1">Not estimated</AppBadge>
          </p>
          <p class="text-[11px] text-ink-faint">
            Reference {{ formatPer(reference) }}:
            {{ reference.kcal === null && reference.proteinG === null ? 'not estimated' : `${refValue(reference.kcal, ' kcal')} · ${refValue(reference.proteinG, ' g protein')}` }}
          </p>
        </div>
        <form v-if="drafts[reference.id]" class="mt-2 flex flex-wrap items-end gap-2" @submit.prevent="save(reference.id)">
          <label class="block">
            <span class="mb-1 block text-[11px] text-ink-muted">kcal {{ formatPer(reference) }}</span>
            <input v-model="drafts[reference.id]!.kcal" type="number" inputmode="decimal" min="0" :max="FOOD_LIMITS.kcalPer.max" step="any" class="field-input h-9 w-28" :placeholder="reference.kcal === null ? 'unknown' : `${reference.kcal} (ref)`" />
          </label>
          <label class="block">
            <span class="mb-1 block text-[11px] text-ink-muted">protein (g)</span>
            <input v-model="drafts[reference.id]!.proteinG" type="number" inputmode="decimal" min="0" :max="FOOD_LIMITS.proteinPer.max" step="any" class="field-input h-9 w-24" :placeholder="reference.proteinG === null ? 'unknown' : `${reference.proteinG} (ref)`" />
          </label>
          <AppButton size="sm" type="submit" class="h-9"><Save /> Save</AppButton>
          <AppButton v-if="estimate" size="sm" variant="ghost" class="h-9" @click="save(reference.id, true)">Clear</AppButton>
        </form>
        <p v-if="messages[reference.id]" class="mt-1.5 text-[11px]" :class="messages[reference.id]!.ok ? 'text-success' : 'text-red-300'" :role="messages[reference.id]!.ok ? 'status' : 'alert'">
          {{ messages[reference.id]!.text }}
        </p>
      </li>
    </ul>
  </div>
</template>
