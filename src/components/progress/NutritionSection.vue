<script setup lang="ts">
import { computed } from 'vue'
import BarChart from '@/components/common/BarChart.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { CALORIE_TOLERANCE, PROTEIN_GOAL_SHARE, recordedAmount, weekStart, type DayRecord, type PeriodSummary } from '@/services/analytics'
import { chartTheme } from '@/utils/chartTheme'
import { percent } from '@/utils/progress'
import ChartBlock from './ChartBlock.vue'
import { chartPoints, daysMet, grams, kcal, litres, mean } from './format'
import MiniStat from './MiniStat.vue'

const props = defineProps<{ days: DayRecord[]; now: PeriodSummary; before: PeriodSummary | null }>()
const n = computed(() => props.now.nutrition)
const chart = computed(() => chartPoints(props.days, weekStart))
type Pick = (d: DayRecord) => number | null
/** Average over the days that have a value; null (a gap, not zero) when none do. */
const values = (pick: Pick) => chart.value.points.map((p) => mean(p.days.map(pick).filter((v): v is number => v !== null)))
const blocks = computed(() => {
  const make = (title: string, unit: string, pick: Pick, target: Pick | null, text: (v: number) => string, axis: (v: number) => string, empty: string) => {
    const data = values(pick)
    const goal = target ? values(target) : null
    return {
      title: `${title}${chart.value.weekly ? ', daily average per week' : ''}`, unit, data, goal, text, axis,
      empty: data.some((v) => v !== null) ? undefined : empty,
      rows: chart.value.points.map((p, i) => [p.title, data[i] === null ? 'Not recorded' : text(data[i] as number), ...(goal ? [goal[i] === null ? 'No target' : text(goal[i] as number)] : [])]),
    }
  }
  const food = (key: 'proteinG' | 'kcal'): Pick => (d) => {
    const amount = recordedAmount(d, key)
    return amount === null ? null : Math.round(amount)
  }
  return [
    make('Protein', 'Protein', food('proteinG'), (d) => d.goals.proteinTargetG, grams, (v) => `${v} g`, 'No food logged in this period.'),
    make('Recorded calories', 'Calories', food('kcal'), props.days.some((d) => d.goals.calorieTarget) ? (d) => d.goals.calorieTarget : null, kcal, String, 'No food logged in this period.'),
    make('Water', 'Water', (d) => d.waterMl || null, (d) => d.goals.waterTargetMl, litres, (v) => `${v / 1000} L`, 'No water logged in this period.'),
    make('Planned meals eaten', 'Meals', (d) => (d.nutrition?.mealsPlanned ? percent(d.nutrition.mealsDone, d.nutrition.mealsPlanned) : null), null, (v) => `${Math.round(v)}%`, (v) => `${v}%`, 'No meals recorded in this period.'),
  ]
})
const goalsAssumed = computed(() => props.days.some((d) => !d.known))
</script>

<template>
  <BaseCard title="Nutrition and water" description="Averages use only days with food or water logged. Days without a record are left out, not counted as zero.">
    <dl class="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
      <MiniStat label="Average protein" :value="n.averageProteinG === null ? '—' : grams(n.averageProteinG)" :hint="before?.nutrition.averageProteinG ? `${grams(before.nutrition.averageProteinG)} before` : `${n.loggedDays} days logged`" />
      <MiniStat label="Protein target reached" :value="daysMet(n.protein)" :hint="`Counts from ${PROTEIN_GOAL_SHARE * 100}% of the target`" />
      <MiniStat label="Average recorded calories" :value="n.averageKcal === null ? '—' : kcal(n.averageKcal)" :hint="before?.nutrition.averageKcal ? `${kcal(before.nutrition.averageKcal)} before` : undefined" />
      <MiniStat label="Calorie target reached" :value="daysMet(n.calories)" :hint="n.calories ? `Within ${CALORIE_TOLERANCE * 100}% of the target` : 'No calorie target set'" />
      <MiniStat label="Planned meals eaten" :value="n.mealPercent === null ? '—' : `${n.mealPercent}%`" :hint="`${n.mealsDone} of ${n.mealsPlanned}`" />
      <MiniStat label="Eaten vs planned protein" :value="n.plannedProteinG ? `${percent(n.consumedProteinG, n.plannedProteinG)}%` : '—'" :hint="n.plannedKcal ? `Calories: ${percent(n.consumedKcal, n.plannedKcal)}% of the plan` : undefined" />
      <MiniStat label="Average water" :value="n.averageWaterMl === null ? '—' : litres(n.averageWaterMl)" :hint="before?.nutrition.averageWaterMl ? `${litres(before.nutrition.averageWaterMl)} before` : undefined" />
      <MiniStat label="Water target reached" :value="daysMet(n.water)" />
    </dl>
    <ul v-if="n.incompleteDays || n.estimatedDays || goalsAssumed" class="mt-3 space-y-1 rounded-lg border border-line px-3 py-2 text-xs text-ink-muted">
      <li v-if="n.incompleteDays">On {{ n.incompleteDays }} day(s) you ate food without an estimate, so the real protein and calories were higher than shown.</li>
      <li v-if="n.estimatedDays">{{ n.estimatedDays }} day(s) include your own PG food estimates.</li>
      <li v-if="goalsAssumed">Targets weren’t recorded for the earliest days, so your first recorded targets are used for them.</li>
    </ul>
    <div class="mt-6 grid gap-6 lg:grid-cols-2">
      <ChartBlock
        v-for="b in blocks" :key="b.unit" :title="b.title" :legend="b.goal ? [{ label: b.unit, color: chartTheme.accent }, { label: 'Target', dashed: true }] : undefined"
        :columns="b.goal ? ['When', b.unit, 'Target'] : ['When', b.unit]" :rows="b.rows" :empty="b.empty"
      >
        <BarChart
          class="h-48" :labels="chart.points.map((p) => p.label)" :series="[{ label: b.unit, data: b.data, color: chartTheme.accent }]" :target="b.goal ? { label: 'Target', data: b.goal } : undefined"
          :summary="`${b.title} for ${days.length} days.`" :y-max="b.unit === 'Meals' ? 100 : undefined" :y-format="b.axis" :tooltip-title="(i) => chart.points[i]?.title ?? ''"
          :tooltip-label="(s, v) => `${s ? 'Target' : b.unit}: ${v === null ? 'not recorded' : b.text(v)}`"
        />
      </ChartBlock>
    </div>
  </BaseCard>
</template>
