<script setup lang="ts">
import { X } from '@lucide/vue'
import { onBeforeUnmount, useId, useTemplateRef, watch } from 'vue'

/**
 * Accessible modal built on the native <dialog> element:
 * focus trapping, Esc to close and the top layer come from the browser.
 */
const props = withDefaults(
  defineProps<{
    open: boolean
    title: string
    description?: string
    size?: 'md' | 'lg'
  }>(),
  { size: 'md', description: undefined },
)

const emit = defineEmits<{ close: [] }>()

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const titleId = useId()

watch(
  () => [props.open, dialog.value] as const,
  ([open, el]) => {
    if (!el) return
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  if (dialog.value?.open) dialog.value.close()
})

function onBackdropClick(event: MouseEvent): void {
  if (event.target === dialog.value) emit('close')
}
</script>

<template>
  <dialog
    ref="dialog"
    :aria-labelledby="titleId"
    class="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-hidden rounded-xl border border-line-strong bg-surface p-0 text-ink shadow-2xl shadow-black/60 backdrop:bg-black/70 backdrop:backdrop-blur-[2px]"
    :class="size === 'lg' ? 'max-w-2xl' : 'max-w-lg'"
    @cancel.prevent="emit('close')"
    @click="onBackdropClick"
  >
    <div v-if="open" class="flex max-h-[calc(100dvh-2rem)] flex-col">
      <header class="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
        <div class="min-w-0">
          <h2 :id="titleId" class="text-base font-semibold text-ink">{{ title }}</h2>
          <p v-if="description" class="mt-0.5 text-sm text-ink-muted">{{ description }}</p>
        </div>
        <button
          type="button"
          class="-mr-1.5 rounded-md p-1.5 text-ink-faint transition-colors hover:bg-surface-2 hover:text-ink"
          aria-label="Close dialog"
          @click="emit('close')"
        >
          <X class="size-4" />
        </button>
      </header>
      <div class="overflow-y-auto px-5 py-4">
        <slot />
      </div>
      <footer v-if="$slots.footer" class="flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3.5">
        <slot name="footer" />
      </footer>
    </div>
  </dialog>
</template>
