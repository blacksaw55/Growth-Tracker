<script setup lang="ts">
import { Download } from '@lucide/vue'
import { computed, ref, useId, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import { useDraft } from '@/composables/useDraft'
import { weekStart } from '@/services/analytics'
import { lastDay, periodOf, type JourneyContext } from '@/services/journey/context'
import { ANSWER_MAX, RATINGS, REFLECTION_QUESTIONS } from '@/services/journey/fields'
import { filterReflections, reflectionsText } from '@/services/journey/reflections'
import { useJourneyStore } from '@/stores/journey'
import { addDaysISO, diffInDays, parseISODate } from '@/utils/date'
import { kg, minutesText, shortDate, signed } from '../format'
import MiniStat from '../MiniStat.vue'

const props = defineProps<{ ctx: JourneyContext }>()
const journey = useJourneyStore()
const uid = useId()
const firstWeek = computed(() => weekStart(props.ctx.source.challenge.startDate))
const number = (week: string) => diffInDays(firstWeek.value, week) / 7 + 1
/** Every challenge week so far, latest first. */
const weeks = computed(() => {
  const out: string[] = []
  for (let w = firstWeek.value; w <= lastDay(props.ctx); w = addDaysISO(w, 7)) out.unshift(w)
  return out
})
const week = ref(weeks.value[0] ?? '')
const name = (w: string) => `Week ${number(w)}, ${shortDate(w)} – ${shortDate(addDaysISO(w, 6))}`

const answers = ref<Record<string, string>>({})
const ratings = ref<Record<string, number>>({})
const error = ref<string | null>(null)
let editing = week.value
const { dirty, touch, flush } = useDraft(() => {
  const result = journey.saveReflection(editing, answers.value, ratings.value)
  error.value = result.ok ? null : result.error
})
function load(): void {
  const r = journey.reflectionFor(week.value)
  answers.value = { ...r?.answers }
  ratings.value = { ...r?.ratings }
}
watch(week, (next) => {
  flush() // what was typed belongs to the week it was typed for
  editing = next
  load()
}, { immediate: true, flush: 'sync' })
const saved = computed(() => journey.reflectionFor(week.value))
watch(saved, () => { if (!dirty.value) load() }, { deep: true })
function rate(key: string, value: number): void {
  if (ratings.value[key] === value) delete ratings.value[key]
  else ratings.value[key] = value
  touch()
}
const stats = computed(() => periodOf(props.ctx, { from: week.value, to: addDaysISO(week.value, 6) }))
const share = (g: { met: number; of: number }) => (g.of ? `${g.met} of ${g.of} days` : '—')

// ── Past weeks ─────────────────────────────────────────────────────────────
const query = ref('')
const month = ref('')
const months = computed(() => [...new Set(journey.reflections.map((r) => r.weekStart.slice(0, 7)))].sort().reverse())
const monthName = (m: string) => parseISODate(`${m}-01`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
const found = computed(() => filterReflections(journey.reflections, query.value, month.value).reverse())
const excerpt = (a: Record<string, string>) => REFLECTION_QUESTIONS.map((q) => a[q.key]).find(Boolean) ?? 'Ratings only'
function open(w: string): void {
  week.value = w
  document.getElementById(`${uid}-form`)?.scrollIntoView({ block: 'start' })
}
async function download(): Promise<void> {
  flush()
  const { saveBlob } = await import('@/services/pdf/exportReport')
  saveBlob(new Blob([reflectionsText(journey.reflections, props.ctx.source.challenge.startDate)], { type: 'text/plain;charset=utf-8' }), `My-Growth-Tracker-Reflections-${props.ctx.source.today}.txt`)
}
const removing = ref(false)
function remove(): void {
  removing.value = false
  answers.value = {}
  ratings.value = {}
  journey.deleteReflection(week.value)
}
</script>

<template>
  <div class="space-y-6">
    <BaseCard v-if="!weeks.length" title="Weekly reflection"><p class="text-sm text-ink-muted">Your first weekly reflection opens when the challenge starts.</p></BaseCard>
    <BaseCard v-else :id="`${uid}-form`" title="Weekly reflection" description="Private, optional and saved as you type. It is never sent to any AI service.">
      <div class="sm:max-w-sm"><label :for="`${uid}-week`" class="mb-1 block text-xs text-ink-muted">Week</label><select :id="`${uid}-week`" v-model="week" class="field-input"><option v-for="w in weeks" :key="w" :value="w">{{ name(w) }}{{ journey.reflectionFor(w) ? ' (written)' : '' }}</option></select></div>
      <h3 class="mt-5 text-xs font-medium text-ink-muted">What you recorded that week</h3>
      <dl class="mt-2 grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
        <MiniStat label="Study" :value="minutesText(stats.learning.minutes)" :hint="`${stats.learning.topics} topic${stats.learning.topics === 1 ? '' : 's'} completed`" />
        <MiniStat label="Workouts" :value="stats.fitness.planned ? `${stats.fitness.completed} of ${stats.fitness.planned}` : String(stats.fitness.workouts)" />
        <MiniStat label="Routine" :value="stats.routinePercent === null ? '—' : `${stats.routinePercent}%`" />
        <MiniStat label="Protein target" :value="share(stats.nutrition.protein)" />
        <MiniStat label="Water target" :value="share(stats.nutrition.water)" />
        <MiniStat label="Weight change" :value="stats.weight.changeKg === null ? '—' : signed(stats.weight.changeKg, kg)" :hint="stats.weight.changeKg === null ? 'Needs two weigh-ins' : undefined" />
      </dl>
      <div class="mt-6 grid gap-x-6 gap-y-3 sm:grid-cols-2">
        <fieldset v-for="r in RATINGS" :key="r.key" class="flex items-center justify-between gap-3">
          <legend class="float-left text-sm text-ink-muted">{{ r.label }}</legend>
          <div class="flex gap-1"><button v-for="n in 5" :key="n" type="button" :aria-pressed="ratings[r.key] === n" :aria-label="`${r.label}: ${n} of 5`" class="size-9 rounded-md border text-xs tabular-nums transition-colors" :class="ratings[r.key] === n ? 'border-accent/60 bg-accent/20 font-semibold text-ink' : 'border-line text-ink-faint hover:border-line-strong hover:text-ink'" @click="rate(r.key, n)">{{ n }}</button></div>
        </fieldset>
      </div>
      <div class="mt-6 space-y-4">
        <div v-for="q in REFLECTION_QUESTIONS" :key="q.key"><label :for="`${uid}-${q.key}`" class="mb-1 block text-xs text-ink-muted">{{ q.label }}</label><textarea :id="`${uid}-${q.key}`" v-model="answers[q.key]" rows="2" class="field-input" :maxlength="ANSWER_MAX" @input="touch" @blur="flush" /></div>
      </div>
      <div class="mt-3 flex min-h-9 items-center justify-between gap-3"><p class="text-xs text-ink-faint" role="status">{{ error ?? (dirty ? 'Saving…' : saved ? 'Saved' : 'Nothing written yet') }}</p><AppButton v-if="saved" size="sm" variant="ghost" @click="removing = true">Delete this week’s reflection</AppButton></div>
    </BaseCard>

    <BaseCard v-if="journey.reflections.length" title="Past reflections">
      <template #actions><AppButton size="sm" @click="download"><Download /> Export as text</AppButton></template>
      <div class="grid gap-3 sm:grid-cols-2">
        <div><label :for="`${uid}-q`" class="mb-1 block text-xs text-ink-muted">Search</label><input :id="`${uid}-q`" v-model="query" type="search" class="field-input" /></div>
        <div><label :for="`${uid}-m`" class="mb-1 block text-xs text-ink-muted">Month</label><select :id="`${uid}-m`" v-model="month" class="field-input"><option value="">All months</option><option v-for="m in months" :key="m" :value="m">{{ monthName(m) }}</option></select></div>
      </div>
      <p v-if="!found.length" class="mt-4 text-sm text-ink-muted" role="status">Nothing found.</p>
      <ul v-else class="mt-3 divide-y divide-line"><li v-for="r in found" :key="r.id"><button type="button" class="w-full py-3 text-left hover:opacity-80" @click="open(r.weekStart)"><span class="block text-sm text-ink">{{ name(r.weekStart) }}</span><span class="mt-0.5 line-clamp-2 block break-words text-xs text-ink-faint">{{ excerpt(r.answers) }}</span></button></li></ul>
    </BaseCard>
    <ConfirmDialog :open="removing" title="Delete this reflection?" :description="`Everything written for ${week ? name(week) : ''} will be deleted.`" @close="removing = false" @confirm="remove" />
  </div>
</template>
