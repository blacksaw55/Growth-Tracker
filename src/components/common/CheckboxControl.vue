<script setup lang="ts">
import { Check } from '@lucide/vue'

/**
 * A native checkbox with a custom box. The root is a <label>, so the whole
 * row/card passed in the default slot is clickable and keyboard-accessible.
 * Layout classes (flex, gap, padding…) come from the parent.
 */
const checked = defineModel<boolean>({ required: true })

withDefaults(
  defineProps<{
    /** Accessible name for the checkbox. */
    label: string
    placement?: 'start' | 'end'
  }>(),
  { placement: 'start' },
)
</script>

<template>
  <label class="group cursor-pointer select-none">
    <input v-model="checked" type="checkbox" class="peer sr-only" :aria-label="label" />
    <span
      aria-hidden="true"
      class="flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-accent/70 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-canvas"
      :class="[
        placement === 'end' ? 'order-last' : '',
        checked
          ? 'border-accent bg-accent text-white'
          : 'border-line-strong bg-surface-2 text-transparent group-hover:border-ink-faint',
      ]"
    >
      <Check class="size-3" :stroke-width="3.25" />
    </span>
    <slot />
  </label>
</template>
