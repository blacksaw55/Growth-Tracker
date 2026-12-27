<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import BarChart from '@/components/common/BarChart.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import LineChart from '@/components/common/LineChart.vue'
import { monthlyBuckets, weeklyBuckets, type AnalyticsSource, type DayRecord, type PeriodSummary } from '@/services/analytics'
import { strengthProgression } from '@/services/fitness'
import { chartTheme } from '@/utils/chartTheme'
import { percent } from '@/utils/progress'
import ChartBlock from './ChartBlock.vue'
import { minutesText, shortDate, signed } from './format'
import MiniStat from './MiniStat.vue'

const props = defineProps<{ source: AnalyticsSource; all: DayRecord[]; now: PeriodSummary; before: PeriodSummary | null }>()
const f = computed(() => props.now.fitness)
const weeks = computed(() => weeklyBuckets(props.source, props.all))
const months = computed(() => monthlyBuckets(props.source, props.all))
const any = computed(() => weeks.value.some((w) => w.summary.fitness.workouts > 0))
const strength = computed(() => strengthProgression(props.source.workouts))
const selectId = useId()
const key = ref('')
watch(strength, (list) => { if (!list.some((s) => s.key === key.value)) key.value = list[0]?.key ?? '' }, { immediate: true })
const chosen = computed(() => strength.value.find((s) => s.key === key.value) ?? null)
const kilos = (n: number) => `${(Math.round(n * 100) / 100).toLocaleString('en-IN')} kg`
</script>

<template>
  <BaseCard title="Fitness" description="Each day uses the workout plan it had at the time. Rest and recovery days are never missed workouts.">
    <dl class="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
      <MiniStat label="Workouts done" :value="String(f.workouts)" :hint="`${f.logged} with sets logged, ${f.quick} only ticked`" />
      <MiniStat label="Planned workouts done" :value="f.planned ? `${f.completed} of ${f.planned}` : '—'" :hint="`${f.missed} missed${f.extra ? `, ${f.extra} extra` : ''}`" />
      <MiniStat label="Attendance" :value="f.planned ? `${percent(f.completed, f.planned)}%` : '—'" :hint="before?.fitness.planned ? `${percent(before.fitness.completed, before.fitness.planned)}% before` : undefined" />
      <MiniStat label="Active time" :value="minutesText(f.activeMinutes)" hint="Pauses not counted" />
      <MiniStat label="Sets logged" :value="String(f.sets)" :hint="before ? `${signed(f.sets - before.fitness.sets, String)} vs before` : undefined" />
      <MiniStat label="Volume" :value="f.volumeKg ? kilos(f.volumeKg) : '—'" hint="Weight × reps" />
      <MiniStat label="Personal bests" :value="String(f.personalBests.length)" hint="Times you beat an earlier best" />
      <MiniStat label="Recovery days done" :value="f.recoveryPlanned ? `${f.recoveryDone} of ${f.recoveryPlanned}` : '—'" />
    </dl>
    <div class="mt-6 grid gap-6 lg:grid-cols-2">
      <ChartBlock
        title="Workouts per week, whole challenge" :legend="[{ label: 'Done', color: chartTheme.accent }, { label: 'Planned', dashed: true }]" :columns="['Week of', 'Done', 'Planned']"
        :rows="weeks.map((w) => [shortDate(w.from), String(w.summary.fitness.workouts), String(w.summary.fitness.planned)])" :empty="any ? undefined : 'No finished workouts yet.'"
      >
        <BarChart class="h-48" :labels="weeks.map((w) => shortDate(w.from))" :series="[{ label: 'Done', data: weeks.map((w) => w.summary.fitness.workouts), color: chartTheme.accent }]" :target="{ label: 'Planned', data: weeks.map((w) => w.summary.fitness.planned) }" summary="Workouts done each week against the plan." :y-step="1" />
        <p class="mt-2 text-xs text-ink-muted">By month: {{ months.map((m) => `${new Date(`${m.from}T00:00:00`).toLocaleDateString('en-IN', { month: 'short' })} ${m.summary.fitness.completed}/${m.summary.fitness.planned}`).join(' · ') }}</p>
      </ChartBlock>
      <ChartBlock title="Volume per week" :columns="['Week of', 'Volume']" :rows="weeks.map((w) => [shortDate(w.from), kilos(w.summary.fitness.volumeKg)])" :empty="weeks.some((w) => w.summary.fitness.volumeKg) ? undefined : 'Log weights and reps to see your volume.'">
        <BarChart class="h-48" :labels="weeks.map((w) => shortDate(w.from))" :series="[{ label: 'Volume', data: weeks.map((w) => w.summary.fitness.volumeKg), color: chartTheme.accent }]" summary="Weight times reps lifted each week." :y-format="(v) => (v >= 1000 ? `${v / 1000}t` : `${v}`)" :tooltip-label="(_, v) => `Volume: ${kilos(v ?? 0)}`" />
      </ChartBlock>
    </div>
    <div class="mt-6">
      <div v-if="chosen" class="mb-2 flex flex-wrap items-center gap-2">
        <label :for="selectId" class="text-xs text-ink-muted">Exercise</label>
        <select :id="selectId" v-model="key" class="field-input w-auto max-w-full"><option v-for="s in strength" :key="s.key" :value="s.key">{{ s.name }}</option></select>
        <span class="text-xs text-ink-muted">{{ signed(chosen.changeKg, kilos) }} since your first workout</span>
      </div>
      <ChartBlock
        title="Strength: heaviest set per workout" :columns="['Date', 'Heaviest set']" :rows="(chosen?.points ?? []).map((p) => [shortDate(p.date), `${kilos(p.weightKg)}${p.reps ? ` × ${p.reps}` : ''}`])"
        :empty="!chosen ? 'Log weighted sets to see your strength progress.' : chosen.points.length < 2 ? 'One workout logged. The chart starts with the second.' : undefined"
      >
        <LineChart v-if="chosen" class="h-48" :labels="chosen.points.map((p) => shortDate(p.date))" :series="[{ label: 'Heaviest set', data: chosen.points.map((p) => p.weightKg), color: chartTheme.accent }]" :summary="`${chosen.name}: from ${kilos(chosen.first.weightKg)} to ${kilos(chosen.latest.weightKg)}.`" :y-format="(v) => `${v} kg`" />
      </ChartBlock>
    </div>
  </BaseCard>
</template>
