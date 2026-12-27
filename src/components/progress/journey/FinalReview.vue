<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import BaseCard from '@/components/common/BaseCard.vue'
import type { JourneyContext } from '@/services/journey/context'
import { FINAL_QUESTIONS } from '@/services/journey/fields'
import { dayLabel } from '../format'
import ReviewAnswers from './ReviewAnswers.vue'

const props = defineProps<{ ctx: JourneyContext }>()
const challenge = computed(() => props.ctx.source.challenge)
const finished = computed(() => props.ctx.source.today >= challenge.value.endDate)
</script>

<template>
  <BaseCard title="Final review" description="Your own words about the whole challenge. Every question is optional.">
    <p v-if="!finished" class="text-sm text-ink-muted">This opens on Day {{ challenge.totalDays }}, {{ dayLabel(challenge.endDate) }}. Until then, use the milestone reviews.</p>
    <template v-else>
      <ReviewAnswers id="final" :ctx="ctx" kind="final" :day="challenge.totalDays" :to="challenge.endDate" :questions="FINAL_QUESTIONS" />
      <p class="mt-4 text-xs text-ink-faint">Finishing the review changes nothing else: the challenge isn’t reset and all your records stay. To save it as a PDF, choose “Entire challenge” in <RouterLink :to="{ path: '/progress', query: { section: 'reports' } }" class="text-accent hover:underline">Reports</RouterLink> and turn on “Reflections and reviews”.</p>
    </template>
  </BaseCard>
</template>
