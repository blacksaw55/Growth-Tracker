<script setup lang="ts">
import { Award } from '@lucide/vue'
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ProgressBar from '@/components/common/ProgressBar.vue'
import { achievements, bestPeriods } from '@/services/journey/achievements'
import type { JourneyContext } from '@/services/journey/context'
import { AREA_LABELS } from '@/services/journey/fields'
import { dayLabel } from '../format'

const props = defineProps<{ ctx: JourneyContext }>()
const all = computed(() => achievements(props.ctx))
const earned = computed(() => all.value.filter((a) => a.earnedOn).sort((a, b) => b.earnedOn!.localeCompare(a.earnedOn!)))
const share = (a: (typeof all.value)[number]) => (a.progress?.of ? a.progress.now / a.progress.of : 0)
const next = computed(() => all.value.filter((a) => !a.earnedOn).sort((a, b) => share(b) - share(a)))
const bests = computed(() => bestPeriods(props.ctx))
const area = (a: string) => (a === 'challenge' ? 'Challenge' : AREA_LABELS[a as keyof typeof AREA_LABELS])
</script>

<template>
  <div class="space-y-6">
    <BaseCard title="Earned" :description="`${earned.length} of ${all.length}. Worked out from your records, so correcting a record corrects these too.`">
      <EmptyState v-if="!earned.length" :icon="Award" title="Nothing earned yet" description="Finish a topic, a workout or a full day and it appears here with its date." />
      <ul v-else class="grid gap-2 sm:grid-cols-2">
        <li v-for="a in earned" :key="a.id" class="min-w-0 rounded-lg border border-line p-3">
          <p class="break-words text-sm font-medium text-ink">{{ a.title }}</p>
          <p class="mt-0.5 text-xs text-ink-muted">{{ area(a.area) }}, {{ dayLabel(a.earnedOn!) }}</p>
          <p class="mt-1 text-xs text-ink-faint">{{ a.how }}</p>
        </li>
      </ul>
    </BaseCard>
    <BaseCard v-if="bests.length" title="Your best periods" description="These can move as you record more.">
      <dl class="grid gap-x-6 text-sm sm:grid-cols-2">
        <div v-for="b in bests" :key="b.id" class="flex items-baseline justify-between gap-3 border-b border-line py-2"><dt class="text-ink-muted">{{ b.title }}</dt><dd class="text-right text-ink">{{ b.value }}<span class="block text-xs text-ink-faint">{{ b.period }}</span></dd></div>
      </dl>
    </BaseCard>
    <BaseCard title="Coming up">
      <p v-if="!next.length" class="text-sm text-ink-muted">Everything here is earned.</p>
      <ul v-else class="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        <li v-for="a in next" :key="a.id" class="min-w-0">
          <div class="flex items-baseline justify-between gap-3"><p class="min-w-0 break-words text-sm text-ink">{{ a.title }}</p><p v-if="a.progress && a.progress.of > 1" class="shrink-0 text-xs tabular-nums text-ink-muted">{{ a.progress.now }} of {{ a.progress.of }}{{ a.progress.unit === '%' ? '%' : '' }}</p></div>
          <ProgressBar v-if="a.progress && a.progress.of > 1" class="mt-1.5" :value="share(a) * 100" :label="`${a.title} progress`" tone="neutral" />
          <p class="mt-1 text-xs text-ink-faint">{{ a.how }}</p>
        </li>
      </ul>
    </BaseCard>
  </div>
</template>
