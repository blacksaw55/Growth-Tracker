<script setup lang="ts">
import { Check, ChevronDown } from '@lucide/vue'
import { computed, ref } from 'vue'
import AppBadge from '@/components/common/AppBadge.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import type { JourneyContext } from '@/services/journey/context'
import { milestones, type Milestone } from '@/services/journey/milestones'
import { dayLabel, shortDate } from '../format'
import MilestoneReview from './MilestoneReview.vue'

const props = defineProps<{ ctx: JourneyContext }>()
const list = computed(() => milestones(props.ctx))
const open = ref<string | null>(null)
const line = (m: Milestone) => (m.status === 'upcoming' ? `${dayLabel(m.date)}, in ${m.daysLeft} day${m.daysLeft === 1 ? '' : 's'}` : m.review?.reviewedAt ? `${dayLabel(m.date)}, reviewed ${shortDate(m.review.reviewedAt.slice(0, 10))}` : `${dayLabel(m.date)}${m.review ? ', draft saved' : ''}`)
const badge = { upcoming: { tone: 'neutral', text: 'Upcoming' }, available: { tone: 'accent', text: 'Ready to review' }, reviewed: { tone: 'success', text: 'Reviewed' } } as const
</script>

<template>
  <BaseCard title="Milestones" description="A milestone is reviewed only when you mark it. You can do that late.">
    <ol>
      <li v-for="(m, i) in list" :key="m.id" class="relative flex gap-3 pb-5 last:pb-0 sm:gap-4">
        <span v-if="i < list.length - 1" class="absolute bottom-0 left-[13px] top-8 w-px bg-line" aria-hidden="true" />
        <span class="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border text-[11px] font-medium tabular-nums" :class="m.status === 'reviewed' ? 'border-success/40 bg-success/10 text-success' : m.status === 'available' ? 'border-accent/50 bg-accent/10 text-ink' : 'border-line text-ink-faint'" aria-hidden="true"><Check v-if="m.status === 'reviewed'" class="size-3.5" /><template v-else>{{ m.day }}</template></span>
        <div class="min-w-0 flex-1">
          <component
            :is="m.status === 'upcoming' ? 'div' : 'button'" :type="m.status === 'upcoming' ? undefined : 'button'" :aria-expanded="m.status === 'upcoming' ? undefined : open === m.id"
            class="flex w-full items-start justify-between gap-3 text-left" @click="m.status !== 'upcoming' && (open = open === m.id ? null : m.id)"
          >
            <span class="min-w-0"><span class="block text-sm font-medium text-ink">Day {{ m.day }}: {{ m.title }}</span><span class="block text-xs text-ink-faint">{{ line(m) }}</span></span>
            <span class="flex shrink-0 items-center gap-1.5"><AppBadge :tone="badge[m.status].tone">{{ badge[m.status].text }}</AppBadge><ChevronDown v-if="m.status !== 'upcoming'" class="size-4 text-ink-faint transition-transform" :class="{ 'rotate-180': open === m.id }" aria-hidden="true" /></span>
          </component>
          <MilestoneReview v-if="open === m.id" :key="m.id" class="mt-4" :ctx="ctx" :milestone="m" />
        </div>
      </li>
    </ol>
  </BaseCard>
</template>
