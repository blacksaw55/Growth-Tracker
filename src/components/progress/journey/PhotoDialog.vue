<script setup lang="ts">
/** Add, replace or edit a photo. The picture is prepared on this device before anything is saved. */
import { Camera, ImagePlus, RotateCw } from '@lucide/vue'
import { computed, nextTick, onBeforeUnmount, ref, useId, useTemplateRef, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseDialog from '@/components/common/BaseDialog.vue'
import { todayISO } from '@/composables/useNow'
import { VIEW_LABELS } from '@/services/journey/fields'
import { sessionOf, weightNear } from '@/services/journey/photos'
import { openPhoto, processPhoto, turned, type Crop } from '@/services/photos/process'
import { useJourneyStore } from '@/stores/journey'
import { usePhotosStore } from '@/stores/photos'
import { useWeightStore } from '@/stores/weight'
import type { PhotoView, ProgressPhoto } from '@/types/journey'
import { kg, shortDate } from '../format'

const props = defineProps<{ open: boolean; photo: ProgressPhoto | null; replacing?: boolean; startDate?: string }>()
const emit = defineEmits<{ close: [] }>()
const journey = useJourneyStore()
const photos = usePhotosStore()
const weight = useWeightStore()
const uid = useId()

const date = ref('')
const view = ref<PhotoView>('front')
const label = ref('')
const caption = ref('')
const notes = ref('')
const measurementId = ref('')
const error = ref<string | null>(null)
const busy = ref(false)
const needsPicture = computed(() => !props.photo || props.replacing)

// ── Picture ────────────────────────────────────────────────────────────────
let bitmap: ImageBitmap | null = null
let preview: HTMLCanvasElement | null = null
const loaded = ref(false)
const turns = ref(0)
const shape = ref<'original' | '3:4' | '1:1'>('original')
const zoom = ref(1)
const centre = ref({ x: 0.5, y: 0.5 })
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
let opening = 0

function clear(): void {
  opening += 1
  bitmap?.close()
  bitmap = null
  preview = null
  loaded.value = false
  turns.value = 0
  zoom.value = 1
  centre.value = { x: 0.5, y: 0.5 }
}
watch(() => props.open, (open) => {
  clear()
  if (!open) return
  const p = props.photo
  error.value = null
  date.value = p?.date ?? props.startDate ?? todayISO.value
  view.value = p?.view ?? 'front'
  label.value = p?.label ?? ''
  caption.value = p?.caption ?? ''
  notes.value = p?.notes ?? ''
  measurementId.value = p?.measurementId ?? ''
}, { immediate: true })
onBeforeUnmount(clear)

async function pick(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  clear()
  const mine = opening
  error.value = null
  busy.value = true
  try {
    const opened = await openPhoto(file)
    if (mine !== opening) return opened.close()
    bitmap = opened
    loaded.value = true
    redraw()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'This photo can’t be opened.'
  } finally {
    busy.value = false
  }
}
function crop(): Crop {
  if (!preview) return { x: 0, y: 0, width: 1, height: 1 }
  const own = preview.width / preview.height
  const want = shape.value === '3:4' ? 0.75 : shape.value === '1:1' ? 1 : own
  const width = Math.min(1, want / own) / zoom.value
  const height = Math.min(1, own / want) / zoom.value
  const at = (c: number, size: number) => Math.min(1 - size, Math.max(0, c - size / 2))
  return { x: at(centre.value.x, width), y: at(centre.value.y, height), width, height }
}
function draw(): void {
  const el = canvas.value
  const ctx = el?.getContext('2d')
  if (!el || !ctx || !preview) return
  const c = crop()
  const w = c.width * preview.width
  const h = c.height * preview.height
  const scale = 800 / Math.max(w, h)
  el.width = Math.round(w * scale)
  el.height = Math.round(h * scale)
  ctx.drawImage(preview, c.x * preview.width, c.y * preview.height, w, h, 0, 0, el.width, el.height)
}
function redraw(): void {
  if (bitmap) preview = turned(bitmap, turns.value, 1200)
  void nextTick(draw)
}
watch([shape, zoom, centre], draw)
watch(turns, redraw)
function move(dx: number, dy: number): void {
  const c = crop()
  const clamp = (v: number, size: number) => Math.min(1 - size / 2, Math.max(size / 2, v))
  centre.value = { x: clamp(c.x + c.width / 2 + dx * c.width, c.width), y: clamp(c.y + c.height / 2 + dy * c.height, c.height) }
}
function drag(event: PointerEvent): void {
  if (!(event.buttons & 1) || !canvas.value) return
  const box = canvas.value.getBoundingClientRect()
  move(-event.movementX / box.width, -event.movementY / box.height)
}
function keys(event: KeyboardEvent): void {
  const step = { ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, -0.05], ArrowDown: [0, 0.05] }[event.key]
  if (!step) return
  event.preventDefault()
  move(step[0]!, step[1]!)
}

// ── Saving ─────────────────────────────────────────────────────────────────
const nearWeight = computed(() => weightNear(weight.entries, date.value))
const nearSession = computed(() => (props.photo || date.value ? sessionOf({ date: date.value, measurementId: null } as ProgressPhoto, journey.measurements) : null))
async function save(): Promise<void> {
  error.value = null
  const details = { date: date.value, view: view.value, label: view.value === 'custom' ? label.value.trim() : '', caption: caption.value.trim(), notes: notes.value.trim(), measurementId: measurementId.value || null }
  if (needsPicture.value && !bitmap) return void (error.value = 'Take or choose a photo first.')
  if (view.value === 'custom' && !details.label) return void (error.value = 'Give the custom view a name.')
  busy.value = true
  try {
    if (props.photo) {
      const result = journey.updatePhoto(props.photo.id, details)
      if (!result.ok) return void (error.value = result.error)
    }
    if (needsPicture.value && bitmap) {
      const picture = await processPhoto(bitmap, turns.value, crop())
      const result = props.photo ? await photos.replace(props.photo.id, picture) : await photos.add(picture, details)
      if (!result.ok) return void (error.value = result.error)
    }
    emit('close')
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'The photo couldn’t be saved.'
  } finally {
    busy.value = false
  }
}
const title = computed(() => (props.replacing ? 'Replace photo' : props.photo ? 'Edit photo details' : 'Add progress photo'))
</script>

<template>
  <BaseDialog :open="open" size="lg" :title="title" :description="needsPicture ? 'Location and camera details are removed before the photo is saved.' : undefined" @close="emit('close')">
    <form :id="`${uid}-form`" class="space-y-4" novalidate @submit.prevent="save">
      <div v-if="needsPicture">
        <div class="flex flex-wrap gap-2">
          <label class="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 text-sm text-ink focus-within:outline-2 focus-within:outline-accent hover:border-line-strong"><Camera class="size-4" aria-hidden="true" /> Take photo<input type="file" accept="image/*" capture="environment" class="sr-only" @change="pick" /></label>
          <label class="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 text-sm text-ink focus-within:outline-2 focus-within:outline-accent hover:border-line-strong"><ImagePlus class="size-4" aria-hidden="true" /> Choose photo<input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" class="sr-only" data-testid="photo-file" @change="pick" /></label>
        </div>
        <div v-if="loaded" class="mt-3">
          <div class="flex justify-center overflow-hidden rounded-lg border border-line bg-surface-2 p-2">
            <canvas ref="canvas" tabindex="0" role="img" aria-label="Photo preview. Drag or use the arrow keys to move the crop." class="max-h-[45vh] max-w-full cursor-move touch-none rounded object-contain" @pointerdown="($event.target as HTMLElement).setPointerCapture($event.pointerId)" @pointermove="drag" @keydown="keys" />
          </div>
          <div class="mt-3 flex flex-wrap items-end gap-3">
            <AppButton @click="turns = (turns + 1) % 4"><RotateCw /> Rotate</AppButton>
            <div><label :for="`${uid}-shape`" class="mb-1 block text-xs text-ink-muted">Shape</label><select :id="`${uid}-shape`" v-model="shape" class="field-input"><option value="original">Whole photo</option><option value="3:4">Portrait 3:4</option><option value="1:1">Square</option></select></div>
            <div class="min-w-32 flex-1"><label :for="`${uid}-zoom`" class="mb-1 block text-xs text-ink-muted">Zoom</label><input :id="`${uid}-zoom`" v-model.number="zoom" type="range" min="1" max="4" step="0.05" class="h-10 w-full accent-accent" /></div>
          </div>
        </div>
      </div>
      <div class="grid gap-3 sm:grid-cols-2">
        <div><label :for="`${uid}-date`" class="mb-1 block text-xs text-ink-muted">Date</label><input :id="`${uid}-date`" v-model="date" type="date" :max="todayISO" class="field-input" /></div>
        <div><label :for="`${uid}-view`" class="mb-1 block text-xs text-ink-muted">View</label><select :id="`${uid}-view`" v-model="view" class="field-input"><option v-for="(l, v) in VIEW_LABELS" :key="v" :value="v">{{ l }}</option></select></div>
        <div v-if="view === 'custom'" class="sm:col-span-2"><label :for="`${uid}-label`" class="mb-1 block text-xs text-ink-muted">Name of this view</label><input :id="`${uid}-label`" v-model="label" maxlength="60" class="field-input" /></div>
        <div class="sm:col-span-2"><label :for="`${uid}-cap`" class="mb-1 block text-xs text-ink-muted">Caption (optional)</label><input :id="`${uid}-cap`" v-model="caption" maxlength="200" class="field-input" /></div>
        <div v-if="journey.measurements.length" class="sm:col-span-2">
          <label :for="`${uid}-m`" class="mb-1 block text-xs text-ink-muted">Linked measurement</label>
          <select :id="`${uid}-m`" v-model="measurementId" class="field-input"><option value="">{{ nearSession ? `Closest one (${shortDate(nearSession.date)})` : 'None within 3 days' }}</option><option v-for="m in [...journey.measurements].reverse()" :key="m.id" :value="m.id">{{ shortDate(m.date) }}{{ m.time ? `, ${m.time}` : '' }}</option></select>
        </div>
        <div class="sm:col-span-2"><label :for="`${uid}-n`" class="mb-1 block text-xs text-ink-muted">Private notes (optional)</label><textarea :id="`${uid}-n`" v-model="notes" rows="2" maxlength="1000" class="field-input" /></div>
      </div>
      <p class="text-xs text-ink-faint">{{ nearWeight ? `Weight shown with it: ${kg(nearWeight.weightKg)} from ${shortDate(nearWeight.date)}.` : 'No weigh-in within 3 days of this date.' }}</p>
      <p v-if="error" class="text-sm text-red-300" role="alert">{{ error }}</p>
    </form>
    <template #footer><AppButton variant="ghost" @click="emit('close')">Cancel</AppButton><AppButton variant="primary" type="submit" :form="`${uid}-form`" :disabled="busy">{{ busy ? 'Working…' : 'Save photo' }}</AppButton></template>
  </BaseDialog>
</template>
