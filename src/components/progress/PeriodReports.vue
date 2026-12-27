<script setup lang="ts">
import { ChevronLeft, ChevronRight, CircleAlert, CircleCheck, Info } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { monthlyBuckets, observations, summarizePeriod, weeklyBuckets, type AnalyticsSource, type DayRecord } from '@/services/analytics'
import { addDaysISO, diffInDays, parseISODate } from '@/utils/date'
import { comparison, shortDate } from './format'
import MetricTable from './MetricTable.vue'

/** Weekly and monthly reviews. Every sentence is worked out from that period's own records. */
const props = defineProps<{ source: AnalyticsSource; days: DayRecord[] }>()
const kind = ref<'week' | 'month'>('week')
const list = computed(() => (kind.value === 'week' ? weeklyBuckets(props.source, props.days) : monthlyBuckets(props.source, props.days)))
const index = ref(0)
watch(() => [kind.value, list.value.length] as const, () => (index.value = list.value.length - 1), { immediate: true })
const current = computed(() => list.value[index.value] ?? null)
/** While in progress, compared with the same number of days of the period before. */
const previous = computed(() => {
  const before = list.value[index.value - 1]
  const now = current.value
  if (!before || !now) return null
  if (!now.inProgress) return before.summary
  const to = addDaysISO(before.from, diffInDays(now.from, props.source.today))
  return summarizePeriod(props.source, props.days, { from: before.from, to: to < before.to ? to : before.to })
})
const title = computed(() => {
  const b = current.value
  if (!b) return ''
  return kind.value === 'month' ? parseISODate(b.from).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) : `${shortDate(b.from)} – ${shortDate(b.to)}`
})
const notes = computed(() => (current.value ? observations(current.value.summary, previous.value, kind.value === 'week' ? 'the week before' : 'the month before') : []))
const groups = computed(() => [
  { title: 'Goals achieved', icon: CircleCheck, tone: 'text-success', items: notes.value.filter((n) => n.tone === 'good') },
  { title: 'Needs attention', icon: CircleAlert, tone: 'text-warning', items: notes.value.filter((n) => n.tone === 'attention') },
  { title: 'Also', icon: Info, tone: 'text-ink-faint', items: notes.value.filter((n) => n.tone === 'neutral') },
].filter((g) => g.items.length))
</script>

<template>
  <BaseCard title="Weekly and monthly reports" description="Written from your own records — nothing is estimated for missing days.">
    <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
      <div class="flex gap-1.5" role="group" aria-label="Report length">
        <AppButton v-for="k in (['week', 'month'] as const)" :key="k" size="sm" :variant="kind === k ? 'secondary' : 'ghost'" :aria-pressed="kind === k" class="min-h-9" @click="kind = k">{{ k === 'week' ? 'Weekly' : 'Monthly' }}</AppButton>
      </div>
      <div class="flex items-center gap-1">
        <AppButton size="sm" variant="ghost" class="size-9 px-0!" :disabled="index <= 0" aria-label="Previous report" @click="index--"><ChevronLeft /></AppButton>
        <p class="min-w-32 text-center text-xs font-medium text-ink" aria-live="polite">{{ title }}</p>
        <AppButton size="sm" variant="ghost" class="size-9 px-0!" :disabled="index >= list.length - 1" aria-label="Next report" @click="index++"><ChevronRight /></AppButton>
      </div>
    </div>
    <template v-if="current">
      <p v-if="current.inProgress" class="mb-3 text-xs text-ink-muted">Still in progress: {{ current.summary.days }} day{{ current.summary.days === 1 ? '' : 's' }} so far{{ previous ? ', compared with the same days of the period before' : '' }}.</p>
      <p v-if="!notes.length" class="rounded-lg border border-dashed border-line-strong px-3 py-6 text-center text-xs text-ink-faint">Nothing was recorded in this period yet.</p>
      <div v-else class="grid gap-4 sm:grid-cols-2">
        <section v-for="g in groups" :key="g.title">
          <h3 class="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-ink"><component :is="g.icon" class="size-3.5" :class="g.tone" aria-hidden="true" />{{ g.title }}</h3>
          <ul class="space-y-1 text-sm text-ink-muted"><li v-for="n in g.items" :key="n.text">{{ n.text }}</li></ul>
        </section>
      </div>
      <MetricTable class="mt-4" :caption="`${title} compared`" now-label="This period" :before-label="previous ? 'Before' : null" :metrics="comparison(current.summary, previous)" />
    </template>
  </BaseCard>
</template>
