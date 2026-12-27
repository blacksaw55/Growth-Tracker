<script setup lang="ts">
import { Maximize2, Minimize2 } from '@lucide/vue'
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import { useLengthUnit } from '@/composables/useLengthUnit'
import type { JourneyContext } from '@/services/journey/context'
import { VIEW_LABELS } from '@/services/journey/fields'
import { photoDifferences, photoNearDay } from '@/services/journey/photos'
import { usePhotosStore } from '@/stores/photos'
import type { ProgressPhoto } from '@/types/journey'
import { diffInDays } from '@/utils/date'
import { dayLabel, shortDate, signed } from '../format'
import PhotoImage from './PhotoImage.vue'
import SegmentedControl from './SegmentedControl.vue'

const props = defineProps<{ ctx: JourneyContext }>()
const photos = usePhotosStore()
const unit = useLengthUnit()
const uid = useId()
const start = computed(() => props.ctx.source.challenge.startDate)
const total = computed(() => props.ctx.source.challenge.totalDays)
const day = (p: ProgressPhoto) => diffInDays(start.value, p.date) + 1

// Only the same view is compared with itself.
const keyOf = (p: ProgressPhoto) => (p.view === 'custom' ? `custom:${p.label}` : p.view)
const views = computed(() => {
  const groups = new Map<string, ProgressPhoto[]>()
  for (const p of [...props.ctx.journey.photos].sort((a, b) => a.date.localeCompare(b.date))) groups.set(keyOf(p), [...(groups.get(keyOf(p)) ?? []), p])
  return [...groups].filter(([, l]) => l.length > 1).map(([id, l]) => ({ id, label: l[0]!.view === 'custom' ? l[0]!.label : VIEW_LABELS[l[0]!.view], list: l }))
})
const view = ref('')
const group = computed(() => views.value.find((v) => v.id === view.value) ?? views.value[0] ?? null)
const viewId = computed({ get: () => group.value?.id ?? '', set: (v: string) => (view.value = v) })
const first = ref('')
const second = ref('')
watch(group, (g) => {
  if (!g) return
  if (!g.list.some((p) => p.id === first.value)) first.value = g.list[0]!.id
  if (!g.list.some((p) => p.id === second.value)) second.value = g.list.at(-1)!.id
}, { immediate: true })
const a = computed(() => group.value?.list.find((p) => p.id === first.value) ?? null)
const b = computed(() => group.value?.list.find((p) => p.id === second.value) ?? null)

const quick = computed(() => {
  const g = group.value
  if (!g) return []
  const near = (d: number) => photoNearDay(g.list, start.value, d)
  const pairs = [[1, 30], [30, 60], [60, 90], [90, 120], [1, 120]].filter(([, to]) => to! <= total.value)
  if (total.value !== 120) pairs.push([1, total.value])
  return [{ label: 'Day 1 and latest', from: near(1), to: g.list.at(-1) ?? null }, ...pairs.map(([x, y]) => ({ label: `Day ${x} and ${y}`, from: near(x!), to: near(y!) }))].filter((q) => q.from && q.to && q.from.id !== q.to.id)
})

const visible = ref(false)
const mode = ref<'side' | 'slider'>('side')
const split = ref(50)
const zoom = ref(1)
const pan = ref({ x: 0, y: 0 })
const full = ref(false)
watch([first, second], () => { zoom.value = 1; pan.value = { x: 0, y: 0 } })
const picture = computed(() => ({ transform: `translate(${pan.value.x}%, ${pan.value.y}%) scale(${zoom.value})` }))
function drag(event: PointerEvent): void {
  if (zoom.value === 1 || !(event.buttons & 1)) return
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const limit = (zoom.value - 1) * 50
  const keep = (v: number) => Math.min(limit, Math.max(-limit, v))
  pan.value = { x: keep(pan.value.x + (event.movementX / box.width) * 100), y: keep(pan.value.y + (event.movementY / box.height) * 100) }
}
watch(zoom, (z) => { if (z === 1) pan.value = { x: 0, y: 0 } })
const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') full.value = false }
watch(full, (on) => { document.documentElement.style.overflow = on ? 'hidden' : '' })
onMounted(() => {
  void photos.init()
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey)
  document.documentElement.style.overflow = ''
})
const differences = computed(() => (a.value && b.value ? photoDifferences(a.value, b.value, props.ctx.source.weights, props.ctx.journey.measurements, unit.value) : []))
const number = (n: number, u: string) => `${(Math.round(n * 10) / 10).toFixed(1)}${u}`
const apart = computed(() => (a.value && b.value ? Math.abs(diffInDays(a.value.date, b.value.date)) : 0))
const caption = (p: ProgressPhoto) => `Day ${day(p)}, ${shortDate(p.date)}`
</script>

<template>
  <BaseCard title="Before and after" description="Two photos of the same view. They are never stretched or changed.">
    <EmptyState v-if="!group || !a || !b" :icon="Maximize2" title="Nothing to compare yet" description="Add two photos of the same view on different days." />
    <template v-else>
      <SegmentedControl v-if="views.length > 1" v-model="viewId" :options="views" label="View" class="mb-3" />
      <div v-if="quick.length" class="mb-3 flex flex-wrap gap-1.5"><AppButton v-for="q in quick" :key="q.label" size="sm" @click="first = q.from!.id; second = q.to!.id">{{ q.label }}</AppButton></div>
      <div class="grid grid-cols-2 gap-3">
        <div><label :for="`${uid}-a`" class="mb-1 block text-xs text-ink-muted">Before</label><select :id="`${uid}-a`" v-model="first" class="field-input"><option v-for="p in group.list" :key="p.id" :value="p.id">{{ caption(p) }}</option></select></div>
        <div><label :for="`${uid}-b`" class="mb-1 block text-xs text-ink-muted">After</label><select :id="`${uid}-b`" v-model="second" class="field-input"><option v-for="p in group.list" :key="p.id" :value="p.id">{{ caption(p) }}</option></select></div>
      </div>
      <AppButton v-if="!visible" class="mt-4" variant="primary" @click="visible = true">Show the photos</AppButton>
      <Teleport v-else to="body" :disabled="!full">
        <div :class="full ? 'fixed inset-0 z-50 flex flex-col gap-3 overflow-auto bg-canvas p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))]' : 'mt-4 space-y-3'" :role="full ? 'dialog' : undefined" :aria-label="full ? 'Photo comparison' : undefined">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <SegmentedControl v-model="mode" :options="[{ id: 'side', label: 'Side by side' }, { id: 'slider', label: 'Slider' }]" label="Way to compare" />
            <div class="flex gap-2"><AppButton size="sm" @click="visible = false; full = false">Hide</AppButton><AppButton size="sm" @click="full = !full"><component :is="full ? Minimize2 : Maximize2" /> {{ full ? 'Close' : 'Full screen' }}</AppButton></div>
          </div>
          <div v-if="mode === 'side'" class="grid min-h-0 grid-cols-2 gap-2" :class="{ 'flex-1': full }">
            <figure v-for="p in [a, b]" :key="p.id" class="flex min-h-0 min-w-0 flex-col">
              <div class="overflow-hidden rounded-lg border border-line bg-surface-2" :class="[full ? 'min-h-0 flex-1' : 'aspect-3/4', zoom > 1 ? 'cursor-move touch-none' : '']" @pointermove="drag"><div class="size-full" :style="picture"><PhotoImage :photo="p" fit="contain" :alt="caption(p)" /></div></div>
              <figcaption class="mt-1 text-xs text-ink-muted">{{ caption(p) }}</figcaption>
            </figure>
          </div>
          <div v-else class="flex min-h-0 flex-col" :class="{ 'flex-1': full }">
            <div :class="{ 'min-h-0 flex-1': full }">
            <!-- As wide as the wider picture, so the divider and its slider cover the pictures and not the space beside them. -->
            <div data-testid="compare-box" class="relative mx-auto max-w-full overflow-hidden rounded-lg border border-line bg-surface-2" :style="{ aspectRatio: Math.max(a.width / a.height, b.width / b.height) }" :class="[full ? 'h-full' : 'w-full sm:max-w-md', zoom > 1 ? 'cursor-move touch-none' : '']" @pointermove="drag">
              <div class="absolute inset-0" :style="picture"><PhotoImage :photo="b" fit="contain" :alt="`After: ${caption(b)}`" /></div>
              <div class="absolute inset-0 overflow-hidden bg-surface-2" :style="{ clipPath: `inset(0 ${100 - split}% 0 0)` }"><div class="size-full" :style="picture"><PhotoImage :photo="a" fit="contain" :alt="`Before: ${caption(a)}`" /></div></div>
              <div class="pointer-events-none absolute inset-y-0 w-0.5 bg-white" :style="{ left: `${split}%` }" aria-hidden="true" />
            </div>
            </div>
            <label :for="`${uid}-split`" class="mt-2 flex justify-between text-xs text-ink-muted"><span>{{ caption(a) }}</span><span>{{ caption(b) }}</span></label>
            <input :id="`${uid}-split`" v-model.number="split" type="range" min="0" max="100" class="h-10 w-full accent-accent" aria-label="Move the divider between before and after" />
          </div>
          <div class="flex items-center gap-3"><label :for="`${uid}-zoom`" class="text-xs text-ink-muted">Zoom</label><input :id="`${uid}-zoom`" v-model.number="zoom" type="range" min="1" max="3" step="0.1" class="h-10 min-w-0 flex-1 accent-accent sm:max-w-60" /><span v-if="zoom > 1" class="text-xs text-ink-faint">Drag to move</span></div>
        </div>
      </Teleport>
      <dl class="mt-5 divide-y divide-line text-sm">
        <div class="flex justify-between gap-4 py-2"><dt class="text-ink-muted">Time between</dt><dd class="text-right text-ink">{{ apart }} days <span class="block text-xs text-ink-faint">{{ dayLabel(a.date) }} and {{ dayLabel(b.date) }}</span></dd></div>
        <div v-for="d in differences" :key="d.label" class="flex justify-between gap-4 py-2"><dt class="text-ink-muted">{{ d.label }}</dt><dd class="text-right tabular-nums text-ink">{{ signed(d.change, (n) => number(n, d.unit)) }}<span class="block text-xs text-ink-faint">{{ number(d.from, d.unit) }} ({{ shortDate(d.fromDate) }}), {{ number(d.to, d.unit) }} ({{ shortDate(d.toDate) }})</span></dd></div>
      </dl>
      <p v-if="!differences.length" class="mt-2 text-xs text-ink-faint">No weigh-ins or measurements within 3 days of both photos.</p>
    </template>
  </BaseCard>
</template>
