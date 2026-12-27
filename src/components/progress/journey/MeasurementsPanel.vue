<script setup lang="ts">
import { Pencil, Plus, Ruler, Trash2 } from '@lucide/vue'
import { computed, ref, useId } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import LineChart from '@/components/common/LineChart.vue'
import { useLengthUnit } from '@/composables/useLengthUnit'
import type { DateRange } from '@/services/analytics'
import type { JourneyContext } from '@/services/journey/context'
import { partLabel } from '@/services/journey/fields'
import { allGoalStatuses, goalNumber, targetText } from '@/services/journey/goals'
import { partReport, partSeries, readingOf, readingText, recordedParts, sideBySide } from '@/services/journey/measurements'
import { useJourneyStore } from '@/stores/journey'
import type { BodyMeasurement } from '@/types/journey'
import { chartTheme } from '@/utils/chartTheme'
import ChartBlock from '../ChartBlock.vue'
import { dayLabel, shortDate, signed } from '../format'
import MiniStat from '../MiniStat.vue'
import MeasurementDialog from './MeasurementDialog.vue'
import SegmentedControl from './SegmentedControl.vue'

const props = defineProps<{ ctx: JourneyContext; range: DateRange | null }>()
const journey = useJourneyStore()
const unit = useLengthUnit()
const uid = useId()
const parts = computed(() => recordedParts(journey.measurements))
const chosen = ref('')
const part = computed(() => (parts.value.includes(chosen.value) ? chosen.value : (parts.value[0] ?? '')))
const t = (v: number | null) => readingText(v, part.value, unit.value)
const all = computed(() => (part.value ? partReport(journey.measurements, part.value, unit.value) : null))
const period = computed(() => (part.value && props.range ? partReport(journey.measurements, part.value, unit.value, props.range) : null))
const series = computed(() => partSeries(journey.measurements, part.value, unit.value))
const goal = computed(() => allGoalStatuses(props.ctx).find((g) => g.goal.measure === 'measurement' && g.goal.ref === part.value && !g.goal.dropped) ?? null)
const pairs = computed(() => sideBySide(journey.measurements, unit.value))
const history = computed(() => [...journey.measurements].reverse())
const showAll = ref(false)
const values = (m: BodyMeasurement) => Object.keys(m.values).map((p) => `${partLabel(p)} ${readingText(readingOf(m, p, unit.value), p, unit.value)}`).join(', ')
const percent = (n: number | null) => (n === null ? undefined : signed(n, (v) => `${v.toFixed(1)}%`))

const open = ref(false)
const editing = ref<BodyMeasurement | null>(null)
const removing = ref<BodyMeasurement | null>(null)
function edit(m: BodyMeasurement | null): void {
  editing.value = m
  open.value = true
}
</script>

<template>
  <div class="space-y-6">
    <BaseCard title="Body measurements" description="All optional. A change is shown as it is, not as good or bad.">
      <template #actions><AppButton size="sm" variant="primary" @click="edit(null)"><Plus /> Add</AppButton></template>
      <EmptyState v-if="!parts.length" :icon="Ruler" title="No measurements yet" description="Measure what matters to you, for example chest, waist and arms, every two to four weeks." />
      <template v-else>
        <div class="flex flex-wrap items-end justify-between gap-3">
          <div class="min-w-0 flex-1 sm:max-w-60"><label :for="`${uid}-part`" class="mb-1 block text-xs text-ink-muted">Body part</label><select :id="`${uid}-part`" class="field-input" :value="part" @change="chosen = ($event.target as HTMLSelectElement).value"><option v-for="p in parts" :key="p" :value="p">{{ partLabel(p) }}</option></select></div>
          <SegmentedControl v-model="unit" :options="[{ id: 'cm', label: 'cm' }, { id: 'in', label: 'inches' }]" label="Unit" />
        </div>
        <dl v-if="all" class="mt-4 grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
          <MiniStat label="First" :value="t(all.first.value)" :hint="dayLabel(all.first.date)" />
          <MiniStat label="Previous" :value="t(all.previous?.value ?? null)" :hint="all.previous ? dayLabel(all.previous.date) : 'Only one so far'" />
          <MiniStat label="Latest" :value="t(all.latest.value)" :hint="dayLabel(all.latest.date)" />
          <MiniStat label="Change since the first" :value="all.change === null ? '—' : signed(all.change, t)" :hint="all.change === null ? 'Needs two measurements' : percent(all.changePercent)" />
        </dl>
        <p class="mt-3 text-xs text-ink-muted">
          <template v-if="period?.change != null">In the selected period: {{ signed(period.change, t) }} ({{ shortDate(period.first.date) }} to {{ shortDate(period.latest.date) }}). </template>
          <template v-else-if="range">Fewer than two values in the selected period. </template>
          <template v-if="goal">Your goal: {{ targetText(goal.goal, goal.target) }}, now {{ goalNumber(goal.goal, goal.value) }}.</template>
        </p>
        <ChartBlock class="mt-5" :title="`${partLabel(part)} over time`" :columns="['Date', partLabel(part)]" :rows="series.map((s) => [dayLabel(s.date), t(s.value)])">
          <LineChart class="h-56" :labels="series.map((s) => shortDate(s.date))" :series="[{ label: partLabel(part), data: series.map((s) => Math.round(s.value * 10) / 10), color: chartTheme.accent }]" :summary="`${series.length} measurements of ${partLabel(part)}, latest ${t(all?.latest.value ?? null)}.`" :y-format="(v) => t(v)" :tooltip-label="(_i, v) => t(v)" />
        </ChartBlock>
      </template>
    </BaseCard>

    <BaseCard v-if="pairs.length" title="Left and right" description="From the latest day both sides were measured. Small differences are normal and can come from the tape.">
      <dl class="divide-y divide-line text-sm"><div v-for="p in pairs" :key="p.label" class="flex flex-wrap items-baseline justify-between gap-x-4 py-2"><dt class="text-ink-muted">{{ p.label }}, {{ shortDate(p.date) }}</dt><dd class="tabular-nums text-ink">{{ readingText(p.left, 'biceps', unit) }} / {{ readingText(p.right, 'biceps', unit) }} <span class="text-ink-faint">(difference {{ readingText(Math.abs(p.difference), 'biceps', unit) }})</span></dd></div></dl>
    </BaseCard>

    <BaseCard v-if="history.length" title="All entries">
      <ul class="divide-y divide-line">
        <li v-for="m in showAll ? history : history.slice(0, 5)" :key="m.id" class="flex items-start justify-between gap-3 py-3 first:pt-0">
          <div class="min-w-0"><p class="text-sm text-ink">{{ dayLabel(m.date) }}<span v-if="m.time" class="text-ink-faint">, {{ m.time }}</span></p><p class="mt-0.5 break-words text-xs text-ink-muted">{{ values(m) }}</p><p v-if="m.conditions || m.notes" class="mt-0.5 break-words text-xs text-ink-faint">{{ [m.conditions, m.notes].filter(Boolean).join('. ') }}</p></div>
          <div class="flex shrink-0"><AppButton size="sm" variant="ghost" class="size-9 px-0!" :aria-label="`Edit measurement of ${shortDate(m.date)}`" @click="edit(m)"><Pencil /></AppButton><AppButton size="sm" variant="ghost" class="size-9 px-0!" :aria-label="`Delete measurement of ${shortDate(m.date)}`" @click="removing = m"><Trash2 /></AppButton></div>
        </li>
      </ul>
      <AppButton v-if="history.length > 5" size="sm" variant="ghost" class="mt-2" @click="showAll = !showAll">{{ showAll ? 'Show fewer' : `Show all ${history.length}` }}</AppButton>
    </BaseCard>

    <MeasurementDialog :open="open" :entry="editing" @close="open = false" />
    <ConfirmDialog :open="!!removing" title="Delete this measurement?" :description="`All values of ${removing ? dayLabel(removing.date) : ''} will be deleted. Photos linked to it stay.`" @close="removing = null" @confirm="removing && journey.deleteMeasurement(removing.id); removing = null" />
  </div>
</template>
