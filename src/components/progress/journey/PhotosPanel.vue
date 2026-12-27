<script setup lang="ts">
import { Camera, Eye, EyeOff, ImageUp, Pencil, Plus, RefreshCw, Trash2 } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseDialog from '@/components/common/BaseDialog.vue'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import type { JourneyContext } from '@/services/journey/context'
import { VIEW_LABELS } from '@/services/journey/fields'
import { photoCheckpoints } from '@/services/journey/milestones'
import { photoNearDay, weightNear } from '@/services/journey/photos'
import { usePhotosStore, type PhotoState } from '@/stores/photos'
import { useSyncStore } from '@/stores/sync'
import type { ProgressPhoto } from '@/types/journey'
import { addDaysISO, diffInDays } from '@/utils/date'
import { dayLabel, kg, shortDate } from '../format'
import PhotoDialog from './PhotoDialog.vue'
import PhotoImage from './PhotoImage.vue'

const props = defineProps<{ ctx: JourneyContext }>()
const photos = usePhotosStore()
const sync = useSyncStore()
onMounted(() => void photos.init())
/** Hidden every time you come here, until you ask for them. */
const visible = ref(false)
const list = computed(() => [...props.ctx.journey.photos].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)))
const start = computed(() => props.ctx.source.challenge.startDate)
const day = (p: ProgressPhoto) => diffInDays(start.value, p.date) + 1
const viewName = (p: ProgressPhoto) => (p.view === 'custom' ? p.label : VIEW_LABELS[p.view])
const stateText: Record<PhotoState, string> = { device: 'On this device only', waiting: 'Waiting to upload', uploading: 'Uploading…', stored: 'In your private storage', elsewhere: 'Not uploaded yet from another device' }
const checkpoints = computed(() => photoCheckpoints(props.ctx.source.challenge.totalDays).map((d) => {
  const date = addDaysISO(start.value, d - 1)
  return { day: d, date, taken: !!photoNearDay(props.ctx.journey.photos, start.value, d, 3), future: date > props.ctx.source.today }
}))

const dialog = ref<{ photo: ProgressPhoto | null; replacing: boolean } | null>(null)
const viewing = ref<ProgressPhoto | null>(null)
const removing = ref<ProgressPhoto | null>(null)
const error = ref<string | null>(null)
async function remove(): Promise<void> {
  const p = removing.value
  removing.value = null
  if (!p) return
  viewing.value = null
  const result = await photos.remove(p.id)
  error.value = result.ok ? null : result.error
}
const current = computed(() => (viewing.value ? (list.value.find((p) => p.id === viewing.value!.id) ?? null) : null))
const currentWeight = computed(() => (current.value ? weightNear(props.ctx.source.weights, current.value.date) : null))
</script>

<template>
  <div class="space-y-6">
    <BaseCard title="Progress photos" description="Optional and private. Only you can open them; there are no public links.">
      <template #actions><AppButton size="sm" variant="primary" @click="dialog = { photo: null, replacing: false }"><Plus /> Add photo</AppButton></template>
      <EmptyState v-if="!list.length" :icon="Camera" title="No photos yet" description="Same place, light, distance and pose each time makes the comparison fair." />
      <template v-else>
        <div class="flex flex-wrap items-center gap-2">
          <AppButton size="sm" @click="visible = !visible"><component :is="visible ? EyeOff : Eye" /> {{ visible ? 'Hide photos' : 'Show photos' }}</AppButton>
          <AppButton v-if="photos.usage.pending && photos.isAccount" size="sm" :disabled="!sync.online || !!photos.uploading" @click="photos.run()"><RefreshCw /> Upload now</AppButton>
          <p class="text-xs text-ink-faint" role="status">{{ photos.uploading ? `Uploading ${photos.uploading.done + 1} of ${photos.uploading.total}` : photos.usage.pending && photos.isAccount ? `${photos.usage.pending} waiting to upload` : `${list.length} photo${list.length === 1 ? '' : 's'}` }}</p>
        </div>
        <ul class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <li v-for="p in list" :key="p.id" class="min-w-0">
            <button type="button" class="block aspect-3/4 w-full overflow-hidden rounded-lg border border-line bg-surface-2 hover:border-line-strong" :aria-label="`Open ${viewName(p)} photo of ${shortDate(p.date)}`" @click="viewing = p">
              <PhotoImage v-if="visible" :photo="p" thumb :alt="`${viewName(p)} view, ${shortDate(p.date)}`" />
              <span v-else class="flex size-full flex-col items-center justify-center gap-1.5 text-xs text-ink-faint"><EyeOff class="size-5" aria-hidden="true" />Hidden</span>
            </button>
            <p class="mt-1.5 truncate text-sm text-ink">{{ viewName(p) }}, day {{ day(p) }}</p>
            <p class="text-xs text-ink-faint">{{ shortDate(p.date) }}. {{ stateText[photos.stateOf(p)] }}<template v-if="photos.replacementWaiting(p)">. New version waiting to upload</template></p>
          </li>
        </ul>
      </template>
      <p v-if="photos.error || error" class="mt-3 text-xs text-warning" role="alert">{{ error ?? photos.error }}</p>
    </BaseCard>

    <BaseCard title="Good days for a photo" description="Suggestions only. Within three days counts.">
      <ul class="flex flex-wrap gap-2">
        <li v-for="c in checkpoints" :key="c.day" class="rounded-lg border px-3 py-1.5 text-xs" :class="c.taken ? 'border-success/30 text-success' : c.future ? 'border-line text-ink-faint' : 'border-line-strong text-ink-muted'">Day {{ c.day }}, {{ shortDate(c.date) }}<span class="sr-only">: </span><span v-if="c.taken"> taken</span><span v-else-if="!c.future"> no photo</span></li>
      </ul>
    </BaseCard>

    <BaseDialog :open="!!current" size="lg" :title="current ? `${viewName(current)}, day ${day(current)}` : ''" @close="viewing = null">
      <div v-if="current" class="space-y-3">
        <div class="flex h-[55vh] items-center justify-center overflow-hidden rounded-lg border border-line bg-surface-2"><PhotoImage :photo="current" fit="contain" :alt="`${viewName(current)} view, ${shortDate(current.date)}`" /></div>
        <p class="text-sm text-ink">{{ dayLabel(current.date) }}<template v-if="current.caption">. {{ current.caption }}</template></p>
        <p class="text-xs text-ink-faint">{{ currentWeight ? `${kg(currentWeight.weightKg)} on ${shortDate(currentWeight.date)}. ` : '' }}{{ stateText[photos.stateOf(current)] }}. {{ photos.availableOffline(current) ? 'Can be opened offline.' : 'Needs a connection to open.' }}</p>
        <p v-if="current.notes" class="whitespace-pre-wrap break-words text-xs text-ink-muted">{{ current.notes }}</p>
      </div>
      <template #footer>
        <AppButton variant="ghost" @click="removing = current"><Trash2 /> Delete</AppButton>
        <AppButton @click="dialog = { photo: current, replacing: true }; viewing = null"><ImageUp /> Replace</AppButton>
        <AppButton @click="dialog = { photo: current, replacing: false }; viewing = null"><Pencil /> Edit</AppButton>
      </template>
    </BaseDialog>
    <PhotoDialog :open="!!dialog" :photo="dialog?.photo ?? null" :replacing="dialog?.replacing" @close="dialog = null" />
    <ConfirmDialog :open="!!removing" title="Delete this photo?" description="The photo is removed from this device and from your private storage. This can’t be undone." @close="removing = null" @confirm="remove" />
  </div>
</template>
