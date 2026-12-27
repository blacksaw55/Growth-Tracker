<script setup lang="ts">
import { Download, FileText } from '@lucide/vue'
import { computed, onMounted, ref, useId, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import CheckboxControl from '@/components/common/CheckboxControl.vue'
import { useLengthUnit } from '@/composables/useLengthUnit'
import { monthlyBuckets, weeklyBuckets, type DateRange } from '@/services/analytics'
import { lastDay, type JourneyContext } from '@/services/journey/context'
import { milestoneRange, milestones } from '@/services/journey/milestones'
import { buildReport, comparisonRange, defaultRange, NO_PRIVATE_PARTS, type CompareWith, type ReportKind, type ReportOptions } from '@/services/journey/reports'
import { usePhotosStore } from '@/stores/photos'
import { usePreferencesStore } from '@/stores/preferences'
import { useSyncStore } from '@/stores/sync'
import { parseISODate } from '@/utils/date'
import { shortDate } from '../format'
import ReportPreview from './ReportPreview.vue'
import SegmentedControl from './SegmentedControl.vue'

const props = defineProps<{ ctx: JourneyContext }>()
const preferences = usePreferencesStore()
const photos = usePhotosStore()
const sync = useSyncStore()
const unit = useLengthUnit()
const uid = useId()
onMounted(() => void photos.init())

const kinds: { id: ReportKind; label: string }[] = [{ id: 'daily', label: 'Day' }, { id: 'weekly', label: 'Week' }, { id: 'monthly', label: 'Month' }, { id: 'milestone', label: 'Milestone' }, { id: 'custom', label: 'Custom dates' }, { id: 'challenge', label: 'Entire challenge' }]
const kind = ref<ReportKind>('weekly')
const start = computed(() => props.ctx.source.challenge.startDate)
const end = computed(() => lastDay(props.ctx))
const day = ref(end.value)
const weeks = computed(() => weeklyBuckets(props.ctx.source, props.ctx.days).map(({ from, to }) => ({ from, to })).reverse())
const months = computed(() => monthlyBuckets(props.ctx.source, props.ctx.days).map(({ from, to }) => ({ from, to })).reverse())
const stones = computed(() => milestones(props.ctx).filter((m) => m.status !== 'upcoming').reverse())
const week = ref(0)
const month = ref(0)
const stone = ref(0)
const from = ref(start.value)
const to = ref(end.value)
watch(from, (v) => { if (v && v > to.value) to.value = v })
watch(to, (v) => { if (v && v < from.value) from.value = v })

const range = computed<DateRange>(() => {
  switch (kind.value) {
    case 'daily': return { from: day.value || end.value, to: day.value || end.value }
    case 'weekly': return weeks.value[week.value] ?? defaultRange(props.ctx, 'weekly')
    case 'monthly': return months.value[month.value] ?? defaultRange(props.ctx, 'monthly')
    case 'milestone': return stones.value[stone.value] ? milestoneRange(props.ctx, stones.value[stone.value]!.day) : defaultRange(props.ctx, 'daily')
    case 'custom': return { from: from.value || start.value, to: to.value || end.value }
    default: return defaultRange(props.ctx, 'challenge')
  }
})
const milestoneDay = computed(() => (kind.value === 'milestone' ? stones.value[stone.value]?.day : undefined))
const compare = ref<CompareWith>('previous')
const comparisons = computed(() => {
  const names: Record<Exclude<CompareWith, 'none'>, string> = { previous: { daily: 'Day before', weekly: 'Previous week', monthly: 'Previous month', milestone: 'Same number of days before', custom: 'Same number of days before', challenge: '' }[kind.value], milestone: 'Previous milestone', baseline: 'First 7 days' }
  return [...(['previous', 'milestone', 'baseline'] as const).filter((c) => comparisonRange(props.ctx, { kind: kind.value, range: range.value, day: milestoneDay.value, compare: c })).map((id) => ({ id: id as CompareWith, label: names[id] })), { id: 'none' as CompareWith, label: 'No comparison' }]
})
const chosen = computed(() => (comparisons.value.some((c) => c.id === compare.value) ? compare.value : comparisons.value[0]!.id))

// Private parts start off for every new report: another kind, other days, or after closing the preview.
const include = ref({ ...NO_PRIVATE_PARTS })
const withName = ref(false)
watch([kind, () => range.value.from, () => range.value.to], startOver)
function startOver(): void {
  include.value = { ...NO_PRIVATE_PARTS }
  withName.value = false
}
function closePreview(): void {
  showing.value = false
  startOver()
}
const name = computed(() => preferences.profile.name)
const options = computed<ReportOptions>(() => ({ kind: kind.value, range: range.value, day: milestoneDay.value, compare: chosen.value, name: withName.value ? name.value : undefined, include: include.value, unit: unit.value }))
const showing = ref(false)
const report = computed(() => (showing.value ? buildReport(props.ctx, options.value) : null))

/** Photos of the report that can't be opened right now. */
const chosenPhotos = computed(() => (report.value?.sections.flatMap((s) => s.blocks) ?? []).flatMap((b) => (b.type === 'photos' ? b.items : [])).flatMap((i) => props.ctx.journey.photos.find((p) => p.id === i.photoId) ?? []))
const missing = computed(() => chosenPhotos.value.filter((p) => !photos.availableOffline(p) && (!sync.online || !p.uploaded || !photos.isAccount)).length)

const busy = ref(false)
const message = ref<string | null>(null)
const failed = ref(false)
watch(options, () => (message.value = null))
async function download(): Promise<void> {
  const current = report.value
  if (!current) return
  busy.value = true
  failed.value = false
  message.value = null
  try {
    const { reportPdf, saveBlob } = await import('@/services/pdf/exportReport')
    const pictures = new Map<string, { data: Uint8Array; width: number; height: number }>()
    let lost = 0
    for (const p of chosenPhotos.value) {
      try {
        pictures.set(p.fileId, { data: new Uint8Array(await photos.read(p, false)), width: p.width, height: p.height })
      } catch {
        lost += 1
      }
    }
    saveBlob(await reportPdf(current, pictures), current.fileName)
    message.value = `Saved as ${current.fileName}.${lost ? ` ${lost} photo${lost === 1 ? ' is' : 's are'} marked as unavailable in it.` : ''}`
  } catch {
    failed.value = true
    message.value = 'The PDF couldn’t be made. If the app was just updated, reload the page and try again.'
  } finally {
    busy.value = false
  }
}
const monthLabel = (iso: string) => parseISODate(iso).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
const privateParts = [{ key: 'reflections', label: 'Reflections and reviews' }, { key: 'notes', label: 'Private notes' }, { key: 'measurements', label: 'Body measurements' }, { key: 'photos', label: 'Progress photos' }] as const
</script>

<template>
  <BaseCard title="Create a report" description="Made on this device. Nothing is sent to another service.">
    <p v-if="!ctx.days.length" class="text-sm text-ink-muted">Reports open when the challenge starts.</p>
    <template v-else>
      <SegmentedControl v-model="kind" :options="kinds" label="Kind of report" />
      <div class="mt-4 grid gap-3 sm:grid-cols-2">
        <div v-if="kind === 'daily'"><label :for="`${uid}-d`" class="mb-1 block text-xs text-ink-muted">Day</label><input :id="`${uid}-d`" v-model="day" type="date" :min="start" :max="end" class="field-input" /></div>
        <div v-else-if="kind === 'weekly'"><label :for="`${uid}-w`" class="mb-1 block text-xs text-ink-muted">Week</label><select :id="`${uid}-w`" v-model.number="week" class="field-input"><option v-for="(w, i) in weeks" :key="w.from" :value="i">{{ shortDate(w.from) }} – {{ shortDate(w.to) }}</option></select></div>
        <div v-else-if="kind === 'monthly'"><label :for="`${uid}-m`" class="mb-1 block text-xs text-ink-muted">Month</label><select :id="`${uid}-m`" v-model.number="month" class="field-input"><option v-for="(m, i) in months" :key="m.from" :value="i">{{ monthLabel(m.from) }}</option></select></div>
        <div v-else-if="kind === 'milestone'"><label :for="`${uid}-s`" class="mb-1 block text-xs text-ink-muted">Milestone</label><select :id="`${uid}-s`" v-model.number="stone" class="field-input"><option v-for="(m, i) in stones" :key="m.id" :value="i">Day {{ m.day }}: {{ m.title }}</option></select></div>
        <div v-else-if="kind === 'custom'" class="grid grid-cols-2 gap-3 sm:col-span-2 sm:max-w-md"><div><label :for="`${uid}-f`" class="mb-1 block text-xs text-ink-muted">From</label><input :id="`${uid}-f`" v-model="from" type="date" :min="start" :max="end" class="field-input" /></div><div><label :for="`${uid}-t`" class="mb-1 block text-xs text-ink-muted">To</label><input :id="`${uid}-t`" v-model="to" type="date" :min="start" :max="end" class="field-input" /></div></div>
        <div v-if="comparisons.length > 1"><label :for="`${uid}-c`" class="mb-1 block text-xs text-ink-muted">Compare with</label><select :id="`${uid}-c`" :value="chosen" class="field-input" @change="compare = ($event.target as HTMLSelectElement).value as CompareWith"><option v-for="c in comparisons" :key="c.id" :value="c.id">{{ c.label }}</option></select></div>
      </div>
      <fieldset class="mt-5">
        <legend class="text-xs text-ink-muted">Add private parts (off unless you turn them on)</legend>
        <div class="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
          <CheckboxControl v-for="p in privateParts" :key="p.key" v-model="include[p.key]" :label="p.label" class="flex min-h-10 items-center gap-3 text-sm text-ink">{{ p.label }}</CheckboxControl>
          <CheckboxControl v-if="name" v-model="withName" label="Your name" class="flex min-h-10 items-center gap-3 text-sm text-ink">Your name ({{ name }})</CheckboxControl>
        </div>
      </fieldset>
      <div class="mt-4 flex flex-wrap gap-2">
        <AppButton v-if="!showing" variant="primary" @click="showing = true"><FileText /> Preview report</AppButton>
        <template v-else><AppButton variant="primary" :disabled="busy" @click="download"><Download /> {{ busy ? 'Making the PDF…' : 'Download PDF' }}</AppButton><AppButton @click="closePreview">Close preview</AppButton></template>
      </div>
      <p v-if="showing && missing" class="mt-3 text-xs text-warning" role="status">{{ missing }} photo{{ missing === 1 ? '' : 's' }} can’t be opened {{ sync.online ? 'on this device' : 'offline' }}. {{ sync.online ? 'Upload from the device it was added on first' : 'Connect to the internet first' }}, or the PDF will mark {{ missing === 1 ? 'it' : 'them' }} as unavailable.</p>
      <p v-if="message" class="mt-3 text-xs" :class="failed ? 'text-red-300' : 'text-success'" :role="failed ? 'alert' : 'status'">{{ message }}</p>
      <ReportPreview v-if="report" class="mt-5" :report="report" />
    </template>
  </BaseCard>
</template>
