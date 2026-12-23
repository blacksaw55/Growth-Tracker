<script setup lang="ts">
import { Lightbulb } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import ProgressBar from '@/components/common/ProgressBar.vue'
import { useWeightStore } from '@/stores/weight'
import { formatShortDate, parseISODate } from '@/utils/date'

/** Current, start and target weight, change so far and the gentle plateau note. */
const weight = useWeightStore()
const { progress, latest, plateau } = storeToRefs(weight)

const signed = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(1)} kg`
const stats = computed(() => {
  const p = progress.value
  return [
    { label: 'Current', value: p.currentKg !== null ? `${p.currentKg.toFixed(1)} kg` : '—', hint: latest.value ? formatShortDate(parseISODate(latest.value.date)) : 'No weigh-ins yet' },
    { label: 'Start', value: `${p.startKg.toFixed(1)} kg`, hint: 'Set in Settings' },
    { label: 'Target', value: `${p.targetKg.toFixed(1)} kg`, hint: `${(p.targetKg - p.startKg).toFixed(1)} kg goal` },
    { label: 'Change', value: p.gainedKg !== null ? signed(p.gainedKg) : '—', hint: p.remainingKg !== null ? (p.remainingKg > 0 ? `${p.remainingKg.toFixed(1)} kg to go` : 'Target reached') : 'Log a weight to see it' },
  ]
})
</script>

<template>
  <div class="space-y-3">
    <dl class="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <div v-for="s in stats" :key="s.label" class="rounded-lg border border-line bg-surface-2/40 p-3">
        <dt class="text-xs text-ink-muted">{{ s.label }}</dt>
        <dd class="mt-1 text-lg font-semibold tabular-nums text-ink">{{ s.value }}</dd>
        <dd class="text-[11px] text-ink-faint">{{ s.hint }}</dd>
      </div>
    </dl>
    <div class="flex items-center gap-3">
      <ProgressBar class="flex-1" :value="progress.percent" label="Progress from start to target weight" tone="success" />
      <span class="text-xs tabular-nums text-ink-muted">{{ progress.percent }}%</span>
    </div>
    <p class="text-[11px] text-ink-faint">Scale weight includes water, food and muscle — not all gain is muscle. Strength in your logs is the better muscle signal.</p>
    <p v-if="plateau.stalled" class="flex items-start gap-2 rounded-lg border border-warning/25 bg-warning/[0.06] px-3 py-2.5 text-sm text-ink-muted" role="status">
      <Lightbulb class="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
      <span>
        Your 7-day average ({{ plateau.recentKg?.toFixed(1) }} kg) hasn’t gone up over the last two weeks ({{ plateau.earlierKg?.toFixed(1) }} kg before).
        If this continues, consider slightly larger portions or the optional night snack. Nothing has been changed automatically.
      </span>
    </p>
  </div>
</template>
