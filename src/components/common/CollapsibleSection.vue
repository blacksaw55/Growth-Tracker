<script setup lang="ts">
import { ChevronDown } from '@lucide/vue'
import { onMounted, ref, useId } from 'vue'

/**
 * A section with a header button that shows or hides its content.
 * Open by default on wide screens (≥ 1024 px) and, unless `openOnMobile`,
 * collapsed on phones so the page stays short. The choice is remembered for
 * the session.
 */
const props = withDefaults(
  defineProps<{
    title: string
    /** Shown under the title; useful as a summary while collapsed. */
    summary?: string
    /** Remembers open/closed for this browser session. */
    storageKey?: string
    openOnMobile?: boolean
  }>(),
  { summary: undefined, storageKey: undefined, openOnMobile: false },
)

const open = ref(true)
const contentId = useId()
const headingId = useId()

const sessionKey = () => (props.storageKey ? `my-growth-tracker:ui:${props.storageKey}` : null)

onMounted(() => {
  const key = sessionKey()
  const saved = key ? sessionStorage.getItem(key) : null
  open.value = saved !== null ? saved === '1' : props.openOnMobile || window.matchMedia('(min-width: 1024px)').matches
})

function toggle(): void {
  open.value = !open.value
  const key = sessionKey()
  if (key) sessionStorage.setItem(key, open.value ? '1' : '0')
}
</script>

<template>
  <section class="min-w-0" :aria-labelledby="headingId">
    <div class="flex items-center justify-between gap-3">
      <button
        type="button"
        class="group flex min-w-0 flex-1 items-center gap-2 rounded-lg py-1 text-left"
        :aria-expanded="open"
        :aria-controls="contentId"
        @click="toggle"
      >
        <ChevronDown
          class="size-4 shrink-0 text-ink-faint transition-transform duration-200 group-hover:text-ink-muted"
          :class="{ '-rotate-90': !open }"
          aria-hidden="true"
        />
        <span class="min-w-0">
          <h2 :id="headingId" class="text-base font-semibold text-ink">{{ title }}</h2>
          <span v-if="summary" class="mt-0.5 block truncate text-sm text-ink-muted">{{ summary }}</span>
        </span>
      </button>
      <div v-if="$slots.actions && open" class="flex shrink-0 items-center gap-2">
        <slot name="actions" />
      </div>
    </div>
    <div v-show="open" :id="contentId" class="mt-4">
      <slot />
    </div>
  </section>
</template>
