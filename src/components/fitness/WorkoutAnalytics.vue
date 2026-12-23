<script setup lang="ts">
import { ArrowDownRight, ArrowUpRight, Minus, TrendingUp, Trophy } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed, ref, useId, watch } from 'vue'
import EmptyState from '@/components/common/EmptyState.vue'
import LineChart from '@/components/common/LineChart.vue'
import ProgressBar from '@/components/common/ProgressBar.vue'
import { todayISO } from '@/composables/useNow'
import { monthOf, previousMonth, type MonthWorkoutStats } from '@/services/fitness'
import { useFitnessStore } from '@/stores/fitness'
import type { LineSeries } from '@/types/chart'
import { chartTheme } from '@/utils/chartTheme'
import { formatDayMonth, parseISODate } from '@/utils/date'

/** This month vs last month, strength progression per exercise, and personal-best improvements. */
const { thisMonth, lastMonth, strength, pbEvents } = storeToRefs(useFitnessStore())
const selectId = useId()

const monthName = (month: string) => new Date(`${month}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
const current = computed(() => monthOf(todayISO.value))
const previous = computed(() => previousMonth(current.value))

type Row = { label: string; value: (m: MonthWorkoutStats) => number; format: (n: number) => string; hidden?: (m: MonthWorkoutStats) => boolean }
const rows: Row[] = [
  { label: 'Attendance', value: (m) => m.percent, format: (n) => `${n}%`, hidden: (m) => m.planned === 0 },
  { label: 'Planned gym days done', value: (m) => m.completed, format: String },
  { label: 'Workouts finished', value: (m) => m.workouts, format: String },
  { label: 'Sets logged', value: (m) => m.setsLogged, format: String },
  { label: 'Volume (kg × reps)', value: (m) => m.volumeKg, format: (n) => n.toLocaleString('en-IN') },
]
const hasLast = computed(() => lastMonth.value.daysCounted > 0)
const delta = (row: Row) => row.value(thisMonth.value) - row.value(lastMonth.value)
const show = (row: Row, m: MonthWorkoutStats) => (row.hidden?.(m) ? '—' : row.format(row.value(m)))
const comparable = (row: Row) => hasLast.value && !row.hidden?.(thisMonth.value) && !row.hidden?.(lastMonth.value)

// Strength progression
const selected = ref('')
watch(strength, (list) => {
  if (!list.some((s) => s.key === selected.value)) selected.value = list[0]?.key ?? ''
}, { immediate: true })
const chosen = computed(() => strength.value.find((s) => s.key === selected.value) ?? null)
const chart = computed(() => {
  const points = chosen.value?.points ?? []
  const series: LineSeries[] = [{ label: 'Top set', data: points.map((p) => p.weightKg), color: chartTheme.accent }]
  return { labels: points.map((p) => formatDayMonth(parseISODate(p.date))), series }
})
const kg = (n: number) => `${Math.round(n * 100) / 100} kg`

const pbThisMonth = computed(() => pbEvents.value.filter((e) => monthOf(e.date) === current.value).length)
const pbLastMonth = computed(() => pbEvents.value.filter((e) => monthOf(e.date) === previous.value).length)
const shownEvents = computed(() => pbEvents.value.slice(0, 8))
const describe = (e: (typeof pbEvents.value)[number]) =>
  e.metric === 'weight' ? `${kg(e.previous)} → ${kg(e.value)}${e.reps ? ` × ${e.reps}` : ''}` : e.metric === 'reps' ? `${e.previous} → ${e.value} reps` : `${e.previous} s → ${e.value} s`
</script>

<template>
  <div class="space-y-6">
    <section aria-labelledby="month-compare">
      <h3 id="month-compare" class="mb-2 text-xs font-medium text-ink-muted">{{ monthName(current) }} vs {{ monthName(previous) }}</h3>
      <div class="grid gap-3 sm:grid-cols-2">
        <div class="rounded-lg border border-line bg-surface-2/40 p-3">
          <p class="text-xs text-ink-muted">This month · {{ thisMonth.completed }}/{{ thisMonth.planned }} planned gym days</p>
          <p class="mt-1 text-xl font-semibold tabular-nums text-ink">{{ thisMonth.planned ? `${thisMonth.percent}%` : '—' }}</p>
          <ProgressBar v-if="thisMonth.planned" class="mt-2" :value="thisMonth.percent" label="Attendance this month" tone="success" />
          <p class="mt-1.5 text-[11px] text-ink-faint">{{ thisMonth.daysCounted }} day{{ thisMonth.daysCounted === 1 ? '' : 's' }} counted so far{{ thisMonth.extra ? ` · +${thisMonth.extra} extra` : '' }}</p>
        </div>
        <div class="rounded-lg border border-line bg-surface-2/40 p-3">
          <p class="text-xs text-ink-muted">Last month · {{ lastMonth.completed }}/{{ lastMonth.planned }} planned gym days</p>
          <p class="mt-1 text-xl font-semibold tabular-nums text-ink">{{ lastMonth.planned ? `${lastMonth.percent}%` : '—' }}</p>
          <ProgressBar v-if="lastMonth.planned" class="mt-2" :value="lastMonth.percent" label="Attendance last month" />
          <p class="mt-1.5 text-[11px] text-ink-faint">{{ hasLast ? `${lastMonth.daysCounted} days in the challenge` : 'Before the challenge started' }}</p>
        </div>
      </div>

      <div class="mt-3 overflow-x-auto rounded-lg border border-line">
        <table class="w-full min-w-[20rem] text-left text-xs">
          <thead class="bg-surface-2/60 text-[11px] text-ink-faint">
            <tr>
              <th scope="col" class="px-3 py-1.5 font-medium"><span class="sr-only">Measure</span></th>
              <th scope="col" class="px-2 py-1.5 text-right font-medium">This month</th>
              <th scope="col" class="px-2 py-1.5 text-right font-medium">Last month</th>
              <th scope="col" class="px-3 py-1.5 text-right font-medium">Change</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-line tabular-nums">
            <tr v-for="row in rows" :key="row.label">
              <th scope="row" class="px-3 py-1.5 font-normal text-ink-muted">{{ row.label }}</th>
              <td class="px-2 py-1.5 text-right text-ink">{{ show(row, thisMonth) }}</td>
              <td class="px-2 py-1.5 text-right text-ink-muted">{{ hasLast ? show(row, lastMonth) : '—' }}</td>
              <td class="px-3 py-1.5 text-right">
                <span v-if="!comparable(row)" class="text-ink-faint">—</span>
                <span v-else class="inline-flex items-center gap-0.5" :class="delta(row) > 0 ? 'text-success' : delta(row) < 0 ? 'text-warning' : 'text-ink-faint'">
                  <ArrowUpRight v-if="delta(row) > 0" class="size-3" aria-hidden="true" />
                  <ArrowDownRight v-else-if="delta(row) < 0" class="size-3" aria-hidden="true" />
                  <Minus v-else class="size-3" aria-hidden="true" />
                  {{ delta(row) > 0 ? '+' : '' }}{{ row.format(delta(row)) }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="mt-1.5 text-[11px] text-ink-faint">Each day uses the plan it had at the time, so changing the schedule never rewrites past months. A month in progress is compared with a full month.</p>
    </section>

    <section aria-labelledby="strength-progress">
      <h3 id="strength-progress" class="mb-2 text-xs font-medium text-ink-muted">Strength progression (heaviest logged set per workout)</h3>
      <EmptyState v-if="!strength.length" :icon="TrendingUp" title="No weighted sets yet" description="Log weight and reps (and tick the set) to see each exercise’s progress." />
      <template v-else>
        <div class="mb-2 flex flex-wrap items-center gap-2">
          <label :for="selectId" class="text-xs text-ink-muted">Exercise</label>
          <select :id="selectId" v-model="selected" class="field-input h-9 w-auto">
            <option v-for="s in strength" :key="s.key" :value="s.key">{{ s.name }} ({{ s.points.length }})</option>
          </select>
        </div>
        <template v-if="chosen">
          <LineChart
            v-if="chosen.points.length > 1"
            class="h-48"
            :labels="chart.labels"
            :series="chart.series"
            :summary="`${chosen.name}: top set went from ${kg(chosen.first.weightKg)} to ${kg(chosen.latest.weightKg)} over ${chosen.points.length} workouts.`"
            :y-format="(v: number) => `${v} kg`"
          />
          <p v-else class="rounded-md border border-dashed border-line px-3 py-4 text-center text-xs text-ink-faint">One workout logged — the chart appears after the next.</p>
        </template>
        <div class="mt-3 overflow-x-auto rounded-lg border border-line">
          <table class="w-full min-w-[26rem] text-left text-xs">
            <thead class="bg-surface-2/60 text-[11px] text-ink-faint">
              <tr>
                <th scope="col" class="px-3 py-1.5 font-medium">Exercise</th>
                <th scope="col" class="px-2 py-1.5 text-right font-medium">First</th>
                <th scope="col" class="px-2 py-1.5 text-right font-medium">Latest</th>
                <th scope="col" class="px-2 py-1.5 text-right font-medium">Change</th>
                <th scope="col" class="px-3 py-1.5 text-right font-medium">Best this / last month</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-line tabular-nums">
              <tr v-for="s in strength" :key="s.key">
                <th scope="row" class="px-3 py-1.5 font-normal text-ink">{{ s.name }}</th>
                <td class="px-2 py-1.5 text-right text-ink-muted">{{ kg(s.first.weightKg) }}</td>
                <td class="px-2 py-1.5 text-right text-ink">{{ kg(s.latest.weightKg) }}</td>
                <td class="px-2 py-1.5 text-right" :class="s.changeKg > 0 ? 'text-success' : s.changeKg < 0 ? 'text-warning' : 'text-ink-faint'">{{ s.changeKg > 0 ? '+' : '' }}{{ kg(s.changeKg) }}</td>
                <td class="px-3 py-1.5 text-right text-ink-muted">
                  {{ s.bestByMonth[current] !== undefined ? kg(s.bestByMonth[current]!) : '—' }} /
                  {{ s.bestByMonth[previous] !== undefined ? kg(s.bestByMonth[previous]!) : '—' }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="mt-1.5 text-[11px] text-ink-faint">Weights are what you logged — nothing is increased for you. Matched by exercise name.</p>
      </template>
    </section>

    <section aria-labelledby="pb-improvements">
      <h3 id="pb-improvements" class="mb-2 text-xs font-medium text-ink-muted">
        Personal-best improvements · {{ pbThisMonth }} this month, {{ pbLastMonth }} last month
      </h3>
      <EmptyState v-if="!pbEvents.length" :icon="Trophy" title="No improvements yet" description="The first time you log an exercise sets the baseline; beating it shows up here." />
      <ol v-else class="divide-y divide-line rounded-lg border border-line">
        <li v-for="e in shownEvents" :key="`${e.date}-${e.key}-${e.metric}`" class="flex flex-wrap items-baseline justify-between gap-x-3 px-3 py-2 text-xs">
          <span class="text-ink">{{ e.name }} <span class="text-ink-faint">· {{ e.metric === 'weight' ? 'heavier' : e.metric === 'reps' ? 'more reps' : 'longer hold' }}</span></span>
          <span class="tabular-nums text-ink-muted">{{ describe(e) }} <span class="text-ink-faint">· {{ formatDayMonth(parseISODate(e.date)) }}</span></span>
        </li>
      </ol>
    </section>
  </div>
</template>
