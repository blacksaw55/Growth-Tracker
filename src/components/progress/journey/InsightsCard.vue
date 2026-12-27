<script setup lang="ts">
import { CircleAlert, CircleCheck, Info } from '@lucide/vue'
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import BaseCard from '@/components/common/BaseCard.vue'
import type { DateRange } from '@/services/analytics'
import type { JourneyContext } from '@/services/journey/context'
import { insights, type InsightSection } from '@/services/journey/insights'

const props = defineProps<{ ctx: JourneyContext; range: DateRange; previous: DateRange | null; only?: InsightSection[]; title?: string }>()
const list = computed(() => insights(props.ctx, props.range, props.previous, { now: 'in this period', before: 'the period before' }).filter((i) => !props.only || props.only.includes(i.section)))
const icon = { good: CircleCheck, attention: CircleAlert, neutral: Info }
const tone = { good: 'text-success', attention: 'text-warning', neutral: 'text-ink-faint' }
const word = { good: 'Going well', attention: 'Needs attention', neutral: 'Note' }
const link = (s: InsightSection) => (s === 'goals' ? { path: '/progress', query: { section: 'milestones', view: 'goals' } } : { path: '/progress', query: { section: s } })
</script>

<template>
  <BaseCard :title="title ?? 'What your records show'" description="Worked out from what you recorded. These describe what happened, not why.">
    <p v-if="!list.length" class="rounded-lg border border-dashed border-line-strong px-3 py-6 text-center text-xs text-ink-faint">Not enough records in this period to say anything yet.</p>
    <ul v-else class="divide-y divide-line">
      <li v-for="i in list" :key="i.text" class="flex gap-3 py-3 first:pt-0 last:pb-0">
        <component :is="icon[i.tone]" class="mt-0.5 size-4 shrink-0" :class="tone[i.tone]" :aria-label="word[i.tone]" role="img" />
        <div class="min-w-0">
          <p class="text-sm text-ink">{{ i.text }}</p>
          <p class="mt-0.5 text-xs text-ink-faint">{{ i.basis }} <RouterLink v-if="!only && i.section !== 'overview'" :to="link(i.section)" class="whitespace-nowrap underline underline-offset-2 text-accent hover:underline">See {{ i.section }}</RouterLink></p>
        </div>
      </li>
    </ul>
  </BaseCard>
</template>
