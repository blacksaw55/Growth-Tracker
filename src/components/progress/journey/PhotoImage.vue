<script setup lang="ts">
/** Shows a private photo from this device or, when signed in, from your own cloud folder. Its temporary address is released when it leaves the screen. */
import { ImageOff } from '@lucide/vue'
import { onBeforeUnmount, ref, watch } from 'vue'
import { usePhotosStore } from '@/stores/photos'
import type { ProgressPhoto } from '@/types/journey'

const props = withDefaults(defineProps<{ photo: Pick<ProgressPhoto, 'fileId' | 'uploaded'>; alt: string; thumb?: boolean; fit?: 'cover' | 'contain' }>(), { thumb: false, fit: 'cover' })
const photos = usePhotosStore()
const url = ref<string | null>(null)
const error = ref<string | null>(null)
let turn = 0

function release(): void {
  if (url.value) URL.revokeObjectURL(url.value)
  url.value = null
}
watch(() => [props.photo.fileId, props.photo.uploaded, props.thumb] as const, async () => {
  const mine = ++turn
  error.value = null
  try {
    const data = await photos.read(props.photo, props.thumb)
    if (mine !== turn) return
    release()
    url.value = URL.createObjectURL(new Blob([data], { type: 'image/jpeg' }))
  } catch (e) {
    if (mine !== turn) return
    release()
    error.value = e instanceof Error ? e.message : 'This photo can’t be shown right now.'
  }
}, { immediate: true })
onBeforeUnmount(() => {
  turn += 1
  release()
})
</script>

<template>
  <img v-if="url" :src="url" :alt="alt" draggable="false" class="size-full" :class="fit === 'cover' ? 'object-cover' : 'object-contain'" />
  <div v-else-if="error" class="flex size-full flex-col items-center justify-center gap-2 p-3 text-center text-xs text-ink-faint" role="status"><ImageOff class="size-5" aria-hidden="true" />{{ error }}</div>
  <div v-else class="size-full animate-pulse bg-surface-2 motion-reduce:animate-none" role="status"><span class="sr-only">Loading photo</span></div>
</template>
