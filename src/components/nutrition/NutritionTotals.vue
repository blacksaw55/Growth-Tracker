<script setup lang="ts">
import { computed } from 'vue'
import ProgressBar from '@/components/common/ProgressBar.vue'
import { gapTo } from '@/services/nutrition'
import type { DayNutritionSummary, NutritionGoal } from '@/types/nutrition'
import { percent } from '@/utils/progress'
import { estimatedNote, unknownNote } from '@/utils/nutritionFormat'

/**
 * One day's nutrition: eaten vs target at a glance, then planned vs eaten
 * side by side with what is still needed. Planned and eaten are never mixed.
 */
const props = defineProps<{ summary: DayNutritionSummary; goal: NutritionGoal }>()

const fmt = (n: number) => Math.round(n).toLocaleString('en-IN')
const proteinGap = computed(() => gapTo(props.goal.proteinTargetG, props.summary.consumed.proteinG) ?? 0)
const kcalGap = computed(() => gapTo(props.goal.calorieTarget, props.summary.consumed.kcal))
/** How far the plan itself falls short of the target, even if everything is eaten. */
const planShortG = computed(() => gapTo(props.goal.proteinTargetG, props.summary.planned.proteinG) ?? 0)
/** Which numbers are rougher (your PG estimates) and what is left out (PG food not estimated). */
const countsNote = computed(() => {
  const { planned, consumed } = props.summary
  const parts = []
  if (consumed.estimatedItems) parts.push(`Eaten includes ${estimatedNote(consumed.estimatedItems)}.`)
  const unknown = Math.max(planned.unknownItems, consumed.unknownItems)
  if (unknown) parts.push(`Not counted: ${unknownNote(unknown)}.`)
  return parts.join(' ')
})
</script>

<template>
  <div class="space-y-3">
    <div class="grid gap-3 sm:grid-cols-3">
      <div class="rounded-lg border border-line bg-surface-2/40 p-3">
        <p class="flex items-baseline justify-between gap-2 text-xs text-ink-muted">
          Protein eaten
          <span class="tabular-nums text-ink-faint">target {{ goal.proteinTargetG }} g</span>
        </p>
        <p class="mt-1 text-xl font-semibold tabular-nums text-ink">{{ fmt(summary.consumed.proteinG) }} g</p>
        <ProgressBar class="mt-2" :value="percent(summary.consumed.proteinG, goal.proteinTargetG)" label="Protein eaten vs target" tone="success" />
        <p class="mt-1.5 text-[11px] text-ink-faint">{{ proteinGap > 0 ? `${proteinGap} g still needed` : 'Target reached' }}</p>
      </div>
      <div class="rounded-lg border border-line bg-surface-2/40 p-3">
        <p class="flex items-baseline justify-between gap-2 text-xs text-ink-muted">
          Calories eaten
          <span class="tabular-nums text-ink-faint">{{ goal.calorieTarget ? `target ${fmt(goal.calorieTarget)}` : 'no target set' }}</span>
        </p>
        <p class="mt-1 text-xl font-semibold tabular-nums text-ink">≈ {{ fmt(summary.consumed.kcal) }}</p>
        <ProgressBar v-if="goal.calorieTarget" class="mt-2" :value="percent(summary.consumed.kcal, goal.calorieTarget)" label="Calories eaten vs target" tone="neutral" />
        <p class="mt-1.5 text-[11px] text-ink-faint">{{ kcalGap === null ? 'Set a target once maintenance is known' : kcalGap > 0 ? `≈ ${fmt(kcalGap)} kcal still needed` : 'Target reached' }}</p>
      </div>
      <div class="rounded-lg border border-line bg-surface-2/40 p-3">
        <p class="text-xs text-ink-muted">Meals done</p>
        <p class="mt-1 text-xl font-semibold tabular-nums text-ink">
          {{ summary.requiredDone }}/{{ summary.requiredMeals }}
          <span class="text-sm font-normal text-ink-faint">· {{ summary.completionPercent }}%</span>
        </p>
        <ProgressBar class="mt-2" :value="summary.completionPercent" label="Meals done" />
        <p class="mt-1.5 text-[11px] text-ink-faint">
          {{ summary.optionalDone ? `+${summary.optionalDone} optional` : 'Optional meals don’t count against you' }}
        </p>
      </div>
    </div>

    <div class="overflow-hidden rounded-lg border border-line">
      <table class="w-full text-left text-xs">
        <caption class="sr-only">Planned versus eaten today</caption>
        <thead class="bg-surface-2/60 text-[11px] text-ink-faint">
          <tr>
            <th scope="col" class="px-3 py-1.5 font-medium"><span class="sr-only">Nutrient</span></th>
            <th scope="col" class="px-2 py-1.5 text-right font-medium">Planned</th>
            <th scope="col" class="px-2 py-1.5 text-right font-medium">Eaten</th>
            <th scope="col" class="px-2 py-1.5 text-right font-medium">Target</th>
            <th scope="col" class="px-3 py-1.5 text-right font-medium">Still needed</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-line tabular-nums">
          <tr>
            <th scope="row" class="px-3 py-1.5 font-normal text-ink-muted">Protein</th>
            <td class="px-2 py-1.5 text-right text-ink-muted">{{ fmt(summary.planned.proteinG) }} g</td>
            <td class="px-2 py-1.5 text-right text-ink">{{ fmt(summary.consumed.proteinG) }} g</td>
            <td class="px-2 py-1.5 text-right text-ink-muted">{{ goal.proteinTargetG }} g</td>
            <td class="px-3 py-1.5 text-right" :class="proteinGap > 0 ? 'text-warning' : 'text-success'">{{ proteinGap > 0 ? `${proteinGap} g` : '—' }}</td>
          </tr>
          <tr>
            <th scope="row" class="px-3 py-1.5 font-normal text-ink-muted">Calories</th>
            <td class="px-2 py-1.5 text-right text-ink-muted">≈ {{ fmt(summary.planned.kcal) }}</td>
            <td class="px-2 py-1.5 text-right text-ink">≈ {{ fmt(summary.consumed.kcal) }}</td>
            <td class="px-2 py-1.5 text-right text-ink-muted">{{ goal.calorieTarget ? fmt(goal.calorieTarget) : '—' }}</td>
            <td class="px-3 py-1.5 text-right" :class="kcalGap ? 'text-warning' : 'text-ink-faint'">{{ kcalGap ? `≈ ${fmt(kcalGap)}` : '—' }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <p class="text-[11px] leading-relaxed text-ink-faint">
      Approximate. Planned = required meals as planned; eaten = only what you ticked or logged.
      <template v-if="planShortG > 0">{{ ' ' }}The plan is ≈ <span class="text-warning">{{ planShortG }} g protein</span> short of your target — add a protein side or a bigger portion.</template>
      <template v-if="countsNote">{{ ` ${countsNote}` }}</template>
    </p>
  </div>
</template>
