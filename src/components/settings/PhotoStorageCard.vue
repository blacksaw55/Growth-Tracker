<script setup lang="ts">
import { FileArchive } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import CheckboxControl from '@/components/common/CheckboxControl.vue'
import { VIEW_LABELS } from '@/services/journey/fields'
import { useJourneyStore } from '@/stores/journey'
import { usePhotosStore } from '@/stores/photos'

/** Where progress photos are, and a separate backup of the pictures. */
const journey = useJourneyStore()
const photos = usePhotosStore()
onMounted(() => void photos.init())
const size = (b: number) => (b < 1024 ** 2 ? `${Math.max(b ? 1 : 0, Math.round(b / 1024))} KB` : `${(b / 1024 ** 2).toFixed(1)} MB`)
const total = computed(() => journey.photos.reduce((s, p) => s + p.bytes, 0))
const uploaded = computed(() => journey.photos.filter((p) => p.uploaded).length)
const busy = ref(false)
const note = ref<string | null>(null)
async function archive(): Promise<void> {
  busy.value = true
  note.value = null
  try {
    const [{ makeZip }, { saveBlob }] = await Promise.all([import('@/services/photos/archive'), import('@/services/pdf/exportReport')])
    const entries: { name: string; data: Uint8Array }[] = []
    const lost: string[] = []
    for (const p of journey.photos) {
      const view = (p.view === 'custom' ? p.label : VIEW_LABELS[p.view]).replace(/[^\p{L}\p{N}]+/gu, '-')
      const name = `${p.date}-${view}-${p.fileId.slice(0, 8)}.jpg`
      try {
        entries.push({ name, data: new Uint8Array(await photos.read(p, false)) })
      } catch {
        lost.push(p.date)
      }
    }
    if (entries.length) saveBlob(makeZip(entries), `My-Growth-Tracker-Photos-${new Date().toISOString().slice(0, 10)}.zip`)
    note.value = `${entries.length} photo${entries.length === 1 ? '' : 's'} saved.${lost.length ? ` ${lost.length} couldn’t be opened and ${lost.length === 1 ? 'is' : 'are'} not in the file. Connect to the internet and try again.` : ''}`
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <BaseCard title="Progress photos" description="Private pictures, kept apart from the rest of your data.">
    <dl class="grid gap-3 text-sm sm:grid-cols-2">
      <div><dt class="text-xs text-ink-faint">Photos</dt><dd class="text-ink">{{ journey.photos.length }} ({{ size(total) }} in total)</dd></div>
      <div v-if="photos.isAccount"><dt class="text-xs text-ink-faint">In your private storage</dt><dd class="text-ink">{{ uploaded }} of {{ journey.photos.length }}</dd></div>
      <div><dt class="text-xs text-ink-faint">Used on this device</dt><dd class="text-ink">{{ size(photos.usage.bytes) }}</dd></div>
      <div v-if="photos.isAccount"><dt class="text-xs text-ink-faint">Waiting to upload</dt><dd class="text-ink">{{ photos.usage.pending || 'None' }}</dd></div>
    </dl>
    <CheckboxControl v-if="photos.isAccount" :model-value="photos.keepOffline" label="Keep full photos on this device" class="mt-4 flex min-h-10 items-start gap-3 text-sm text-ink" @update:model-value="photos.setKeepOffline($event)">
      <span>Keep full photos on this device<span class="block text-xs text-ink-faint">Lets you open them offline. They also stay after you sign out, so leave this off on a shared device. When it is off, only small previews are kept, until you sign out.</span></span>
    </CheckboxControl>
    <AppButton v-if="journey.photos.length" class="mt-4" :disabled="busy" @click="archive"><FileArchive /> {{ busy ? 'Preparing…' : 'Download photos (ZIP)' }}</AppButton>
    <p v-if="note" class="mt-2 text-xs text-ink-muted" role="status">{{ note }}</p>
    <p v-if="photos.error" class="mt-2 text-xs text-warning" role="alert">{{ photos.error }}</p>
    <p class="mt-3 text-[11px] text-ink-faint">The JSON backup lists your photos (date, view, caption) but does not contain the pictures. Use this ZIP for the pictures. The file isn’t encrypted, so keep it somewhere private.</p>
  </BaseCard>
</template>
