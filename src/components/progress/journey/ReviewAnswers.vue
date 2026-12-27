<script setup lang="ts">
/** The written part of a review: saved as you type, and marked as reviewed only by you. */
import { computed, ref, useId, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import { useDraft } from '@/composables/useDraft'
import type { JourneyContext } from '@/services/journey/context'
import { ANSWER_MAX, type Question } from '@/services/journey/fields'
import { METRIC_LABELS, snapshotChanges, takeSnapshot } from '@/services/journey/milestones'
import { useJourneyStore } from '@/stores/journey'
import type { ReviewKind } from '@/types/journey'
import { kg, minutesText, shortDate } from '../format'

const props = defineProps<{ ctx: JourneyContext; id: string; kind: ReviewKind; day: number; to: string; questions: readonly Question[] }>()
const journey = useJourneyStore()
const review = computed(() => journey.reviewFor(props.id))
const answers = ref<Record<string, string>>({ ...review.value?.answers })
const { dirty, touch, flush } = useDraft(() => journey.saveReviewDraft(props.id, props.kind, props.day, answers.value))
// Changes from another device show up unless you are typing.
watch(() => review.value?.answers, (next) => { if (!dirty.value) answers.value = { ...next } }, { deep: true })
const error = ref<string | null>(null)
const uid = useId()

function complete(): void {
  flush()
  const result = journey.completeReview(props.id, props.kind, props.day, answers.value, takeSnapshot(props.ctx, props.to, new Date().toISOString()))
  error.value = result.ok ? null : result.error
}
const text = (key: string, value: number | null) => {
  if (value === null) return 'not recorded'
  const unit = METRIC_LABELS[key]?.unit
  return unit === 'percent' ? `${value}%` : unit === 'minutes' ? minutesText(value) : unit === 'kg' ? kg(value) : unit === 'days' ? `${value} days` : String(value)
}
const saved = computed(() => (review.value?.snapshot ? Object.keys(METRIC_LABELS).filter((k) => k in review.value!.snapshot!.metrics).map((k) => ({ key: k, label: METRIC_LABELS[k]!.label, value: text(k, review.value!.snapshot!.metrics[k] ?? null) })) : []))
const changes = computed(() => (review.value?.snapshot ? snapshotChanges(props.ctx, review.value.snapshot) : []))
</script>

<template>
  <div class="space-y-4">
    <div v-for="q in questions" :key="q.key">
      <label :for="`${uid}-${q.key}`" class="mb-1 block text-xs text-ink-muted">{{ q.label }}</label>
      <textarea :id="`${uid}-${q.key}`" v-model="answers[q.key]" rows="3" class="field-input" :maxlength="ANSWER_MAX" @input="touch" @blur="flush" />
    </div>
    <div class="flex flex-wrap items-center gap-3">
      <AppButton v-if="!review?.reviewedAt" variant="primary" @click="complete">Mark as reviewed</AppButton>
      <AppButton v-else @click="journey.reopenReview(id)">Open the review again</AppButton>
      <p class="text-xs text-ink-faint" role="status">{{ dirty ? 'Saving…' : review ? 'Saved' : 'Saved as you type' }}</p>
    </div>
    <p v-if="error" class="text-sm text-red-300" role="alert">{{ error }}</p>
    <section v-if="review?.snapshot" class="rounded-lg border border-line p-4">
      <h4 class="text-sm font-medium text-ink">Numbers saved with this review</h4>
      <p class="mt-0.5 text-xs text-ink-faint">{{ shortDate(review.snapshot.from) }} – {{ shortDate(review.snapshot.to) }}, saved {{ shortDate(review.snapshot.takenAt.slice(0, 10)) }}</p>
      <dl class="mt-3 grid gap-x-6 text-sm sm:grid-cols-2"><div v-for="s in saved" :key="s.key" class="flex justify-between gap-3 border-b border-line py-1.5"><dt class="text-ink-muted">{{ s.label }}</dt><dd class="tabular-nums text-ink">{{ s.value }}</dd></div></dl>
      <div v-if="changes.length" class="mt-3 text-xs text-warning" role="status">
        <p>Records of these days were changed after you saved this review:</p>
        <ul class="mt-1 space-y-0.5 text-ink-muted"><li v-for="c in changes" :key="c.key">{{ c.label }}<template v-if="c.key !== 'start'">: {{ text(c.key, c.saved) }} then, {{ text(c.key, c.now) }} now</template></li></ul>
      </div>
      <p v-else class="mt-3 text-xs text-ink-faint">The records of these days are unchanged since then.</p>
    </section>
  </div>
</template>
