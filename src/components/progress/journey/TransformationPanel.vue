<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { useLengthUnit } from '@/composables/useLengthUnit'
import type { JourneyContext } from '@/services/journey/context'
import { transformation } from '@/services/journey/transformation'

const props = defineProps<{ ctx: JourneyContext }>()
const unit = useLengthUnit()
const t = computed(() => transformation(props.ctx, unit.value))
const words = computed(() => [
  { title: 'Where I started', items: t.value.summary.started, empty: 'No starting records.' },
  { title: 'Where I am now', items: t.value.summary.now, empty: '' },
  { title: 'What I achieved', items: t.value.summary.achieved, empty: 'Nothing recorded as reached yet.' },
  { title: 'What remains', items: t.value.summary.remains, empty: 'Nothing left open.' },
  { title: 'What to focus on next', items: t.value.summary.next, empty: 'Nothing stands out in your records.' },
])
const facts = computed(() => [{ title: 'Learning', rows: t.value.learning }, { title: 'Fitness', rows: t.value.fitness }, { title: 'Nutrition', rows: t.value.nutrition }, { title: 'Consistency', rows: t.value.consistency }])
</script>

<template>
  <div class="space-y-6">
    <BaseCard :title="`Day 1 and ${t.nowLabel}`" :description="t.finished ? 'Your whole challenge, from your own records.' : 'Your challenge so far. It becomes your final comparison on the last day.'">
      <div class="grid gap-x-8 gap-y-5 sm:grid-cols-2">
        <section v-for="w in words" :key="w.title" class="min-w-0">
          <h3 class="text-sm font-medium text-ink">{{ w.title }}</h3>
          <ul v-if="w.items.length" class="mt-1.5 space-y-1 text-sm text-ink-muted"><li v-for="i in w.items" :key="i" class="break-words">{{ i }}</li></ul>
          <p v-else class="mt-1.5 text-sm text-ink-faint">{{ w.empty }}</p>
        </section>
      </div>
    </BaseCard>
    <BaseCard v-for="g in [{ title: 'Body', rows: t.body }, { title: 'Strength', rows: t.strength }].filter((x) => x.rows.length)" :key="g.title" :title="g.title">
      <ul class="divide-y divide-line">
        <li v-for="r in g.rows" :key="r.label" class="py-3 first:pt-0 last:pb-0">
          <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"><p class="text-sm text-ink">{{ r.label }}</p><p class="text-sm tabular-nums text-ink-muted">{{ r.start }} <span aria-hidden="true">→</span><span class="sr-only">to</span> <span class="font-medium text-ink">{{ r.now }}</span> <span v-if="r.change !== '—'">({{ r.change }})</span></p></div>
          <p v-if="r.note" class="mt-0.5 text-xs text-ink-faint">{{ r.note }}</p>
        </li>
      </ul>
    </BaseCard>
    <div class="grid gap-6 lg:grid-cols-2">
      <BaseCard v-for="f in facts" :key="f.title" :title="f.title">
        <dl class="divide-y divide-line text-sm">
          <div v-for="r in f.rows" :key="r.label" class="flex items-baseline justify-between gap-4 py-2"><dt class="min-w-0 text-ink-muted">{{ r.label }}</dt><dd class="min-w-0 text-right text-ink">{{ r.value }}<span v-if="r.note" class="block text-xs text-ink-faint">{{ r.note }}</span></dd></div>
        </dl>
      </BaseCard>
    </div>
  </div>
</template>
