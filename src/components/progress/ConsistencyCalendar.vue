<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { recordedAmount, calendar, DAY_STATE_LABELS, type AnalyticsSource, type CalendarDay, type CalendarFilter, type DayRecord, type DayState } from '@/services/analytics'
import { addDaysISO, formatLongDate, parseISODate, weekdayOf } from '@/utils/date'
import { grams, kcal, kg, litres, minutesText, shortDate } from './format'

/** Every day of the challenge at a glance. Arrow keys move between days. State is shown by fill AND mark, not colour alone. */
const props = defineProps<{ source: AnalyticsSource; days: DayRecord[] }>()

const filters: { id: CalendarFilter; label: string }[] = [
  { id: 'overall', label: 'Overall routine' },
  { id: 'learning', label: 'Learning' },
  { id: 'workout', label: 'Workout' },
  { id: 'nutrition', label: 'Nutrition' },
  { id: 'water', label: 'Water' },
]
const filter = ref<CalendarFilter>('overall')
const cells = computed(() => calendar(props.source, props.days, filter.value))
/** Columns are weeks, Monday on top; blanks before the first day. */
const lead = computed(() => (weekdayOf(props.source.challenge.startDate) + 6) % 7)
const weeks = computed(() => Math.ceil((lead.value + cells.value.length) / 7))
const months = computed(() => {
  const out: { label: string; column: number }[] = []
  cells.value.forEach((c, i) => {
    const column = Math.floor((lead.value + i) / 7) + 1
    const label = parseISODate(c.date).toLocaleDateString('en-IN', { month: 'short' })
    if (i !== 0 && !c.date.endsWith('-01')) return
    // Only a few days of the first month: its label would overlap the next one.
    if (out.length && column - out.at(-1)!.column <= 2) out.pop()
    out.push({ label, column })
  })
  return out
})

const lastDay = () => props.days.at(-1)?.date ?? props.source.challenge.startDate
const selected = ref(lastDay())
watch(() => props.source.challenge.startDate, () => (selected.value = lastDay()))
const day = computed(() => props.days.find((d) => d.date === selected.value) ?? null)
const cell = computed(() => cells.value.find((c) => c.date === selected.value) ?? null)

const FILL = ['bg-surface-3', 'bg-accent/30', 'bg-accent/50', 'bg-accent/75', 'bg-accent']
const look = (c: Pick<CalendarDay, 'state' | 'level'>): string => {
  if (c.state === 'full' || c.state === 'partial') return FILL[c.level] as string
  if (c.state === 'missed') return 'bg-surface-3 border border-warning/70'
  if (c.state === 'rest') return `${c.level ? 'bg-ink-faint/60' : 'bg-surface-3'} border border-ink-faint`
  if (c.state === 'open') return 'border border-accent'
  return c.state === 'future' ? 'border border-line' : 'border border-dashed border-line-strong'
}
const MARK: Partial<Record<DayState, string>> = { full: '✓', missed: '×', rest: '–' }
const describe = (c: CalendarDay) => `${formatLongDate(parseISODate(c.date))}: ${DAY_STATE_LABELS[c.state]}${c.percent !== null && c.state === 'partial' ? `, ${c.percent}%` : ''}`
const legend: { state: DayState; level: number; label: string }[] = [
  { state: 'full', level: 4, label: 'Complete' },
  { state: 'partial', level: 2, label: 'Partly (stronger = more)' },
  { state: 'missed', level: 0, label: 'Missed' },
  { state: 'rest', level: 0, label: 'Rest / free day' },
  { state: 'none', level: 0, label: 'No data' },
  { state: 'future', level: 0, label: 'Ahead' },
]

const grid = ref<HTMLElement | null>(null)
function move(event: KeyboardEvent): void {
  const step = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[event.key]
  if (!step) return
  event.preventDefault()
  const next = addDaysISO(selected.value, step)
  if (!cells.value.some((c) => c.date === next)) return
  selected.value = next
  grid.value?.querySelector<HTMLElement>(`[data-date="${next}"]`)?.focus()
}

const details = computed(() => {
  const d = day.value
  if (!d) return []
  const n = d.nutrition
  const workout = d.workout
    ? `${d.workoutTitle ?? 'Workout'} — done${d.workout === 'quick' ? ' (ticked, no sets logged)' : ''}`
    : d.planKind === 'workout' ? `${d.planTitle} — ${d.isToday ? 'not done yet' : 'not done'}`
      : `${d.planTitle || 'Rest'}${d.planKind === 'recovery' ? (d.recoveryDone ? ' — done' : ' — not ticked') : ''}`
  const amount = (key: 'proteinG' | 'kcal', text: (v: number) => string) => {
    const known = recordedAmount(d, key)
    if (known === null) return n?.logged ? 'No estimate for this food' : 'Not recorded'
    return `${n?.unknownItems ? 'at least ' : ''}${text(known)}`
  }
  return [
    ['Routine tasks', d.hasRecord ? `${d.routine.done} of ${d.routine.total}` : 'Nothing recorded'],
    ['Study', `${minutesText(d.studyMinutes)}${d.plannedStudyMinutes ? ` of ${minutesText(d.plannedStudyMinutes)} planned` : ' (free day)'}`],
    ['Topics completed', d.topics.length ? d.topics.join(', ') : 'None'],
    ['Workout', workout],
    ['Meals', n ? `${n.mealsDone} of ${n.mealsPlanned}` : 'Not recorded'],
    ['Protein', amount('proteinG', grams)],
    ['Calories', amount('kcal', kcal)],
    ['Water', d.waterMl === null ? 'Not recorded' : litres(d.waterMl)],
    ['Weight', d.weightKg === null ? 'No weigh-in' : kg(d.weightKg)],
  ] as [string, string][]
})
</script>

<template>
  <BaseCard title="Consistency calendar" :description="`All ${source.challenge.totalDays} days. Choose a day to see what was recorded.`">
    <div class="mb-4 flex flex-wrap gap-1.5" role="group" aria-label="Show">
      <button
        v-for="f in filters" :key="f.id" type="button" :aria-pressed="filter === f.id"
        class="min-h-9 rounded-lg border px-3 text-xs font-medium transition-colors"
        :class="filter === f.id ? 'border-accent/50 bg-accent/15 text-ink' : 'border-line text-ink-muted hover:border-line-strong hover:text-ink'"
        @click="filter = f.id"
      >{{ f.label }}</button>
    </div>

    <div class="overflow-x-auto pb-2">
      <div class="w-max min-w-full">
        <div class="mb-1 grid gap-1 pl-8 text-[10px] text-ink-muted" :style="{ gridTemplateColumns: `repeat(${weeks}, 1.375rem)` }" aria-hidden="true">
          <span v-for="m in months" :key="m.column" class="whitespace-nowrap" :style="{ gridColumnStart: m.column, gridRow: 1 }">{{ m.label }}</span>
        </div>
        <div class="flex gap-1">
          <div class="grid w-7 shrink-0 grid-rows-7 gap-1 text-[10px] leading-[1.375rem] text-ink-muted" aria-hidden="true">
            <span v-for="(n, i) in ['Mon', '', 'Wed', '', 'Fri', '', 'Sun']" :key="i" class="h-[1.375rem]">{{ n }}</span>
          </div>
          <div ref="grid" class="grid grid-flow-col grid-rows-7 gap-1 p-px" role="group" aria-label="Days of the challenge. Use the arrow keys to move." @keydown="move">
            <span v-for="i in lead" :key="`blank-${i}`" class="size-[1.375rem]" aria-hidden="true" />
            <button
              v-for="c in cells" :key="c.date" type="button" :data-date="c.date" :aria-label="describe(c)" :title="describe(c)"
              :aria-pressed="selected === c.date" :tabindex="selected === c.date ? 0 : -1"
              class="flex size-[1.375rem] items-center justify-center rounded text-[10px] leading-none"
              :class="[look(c), c.level >= 3 ? 'text-canvas' : 'text-ink-muted', selected === c.date ? 'outline-2 outline-offset-1 outline-ink' : '']"
              @click="selected = c.date"
            ><span aria-hidden="true">{{ MARK[c.state] ?? '' }}</span></button>
          </div>
        </div>
      </div>
    </div>

    <ul class="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-ink-muted" aria-label="Legend">
      <li v-for="l in legend" :key="l.state" class="flex items-center gap-1.5">
        <span class="flex size-4 items-center justify-center rounded text-[9px]" :class="[look(l), l.level >= 3 ? 'text-canvas' : '']" aria-hidden="true">{{ MARK[l.state] ?? '' }}</span>{{ l.label }}
      </li>
    </ul>

    <section class="mt-4 rounded-lg border border-line bg-surface-2/40 p-4" aria-live="polite">
      <h3 class="text-sm font-medium text-ink">{{ formatLongDate(parseISODate(selected)) }}</h3>
      <p v-if="cell" class="mt-0.5 text-xs text-ink-muted">{{ filters.find((f) => f.id === filter)?.label }}: {{ DAY_STATE_LABELS[cell.state] }}{{ cell.state === 'partial' ? ` (${cell.percent}%)` : '' }}</p>
      <p v-if="!day" class="mt-3 text-xs text-ink-faint">This day hasn’t happened yet.</p>
      <template v-else>
        <dl class="mt-3 grid gap-x-6 gap-y-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
          <div v-for="[label, value] in details" :key="label" class="min-w-0">
            <dt class="text-ink-faint">{{ label }}</dt>
            <dd class="break-words text-ink">{{ value }}</dd>
          </div>
        </dl>
        <p v-if="day.nutrition?.unknownItems || day.nutrition?.estimatedItems" class="mt-3 text-[11px] text-ink-faint">
          <template v-if="day.nutrition.unknownItems">{{ day.nutrition.unknownItems }} eaten food(s) have no estimate, so the real totals are higher. </template>
          <template v-if="day.nutrition.estimatedItems">{{ day.nutrition.estimatedItems }} use your own PG estimate.</template>
        </p>
        <ul v-if="day.notes.length" class="mt-3 space-y-1 border-t border-line pt-3 text-xs">
          <li v-for="n in day.notes" :key="n.label" class="break-words text-ink-muted"><span class="text-ink-faint">{{ n.label }}:</span> {{ n.text }}</li>
        </ul>
        <p class="sr-only">Selected {{ shortDate(selected) }}</p>
      </template>
    </section>
  </BaseCard>
</template>
