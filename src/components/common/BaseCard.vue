<script setup lang="ts">
import { useId } from 'vue'

defineProps<{
  title?: string
  description?: string
}>()

const headingId = useId()
</script>

<template>
  <section
    class="flex min-w-0 flex-col rounded-xl border border-line bg-surface"
    :aria-labelledby="title ? headingId : undefined"
  >
    <header v-if="title || $slots.actions" class="flex items-start justify-between gap-3 px-4 pt-4 sm:px-5 sm:pt-5">
      <div class="min-w-0">
        <h2 v-if="title" :id="headingId" class="text-sm font-medium text-ink">{{ title }}</h2>
        <p v-if="description" class="mt-0.5 text-xs text-ink-faint">{{ description }}</p>
      </div>
      <div v-if="$slots.actions" class="flex shrink-0 items-center gap-2">
        <slot name="actions" />
      </div>
    </header>
    <div class="flex-1 p-4 sm:p-5" :class="{ 'pt-4!': title || $slots.actions }">
      <slot />
    </div>
  </section>
</template>
