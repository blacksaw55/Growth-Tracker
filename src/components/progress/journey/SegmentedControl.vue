<script setup lang="ts" generic="T extends string">
/** A small set of views inside a tab. */
defineProps<{ options: readonly { id: T; label: string }[]; label: string }>()
const model = defineModel<T>({ required: true })
</script>

<template>
  <div class="flex flex-wrap gap-1.5" role="group" :aria-label="label">
    <button
      v-for="o in options" :key="o.id" type="button" :aria-pressed="model === o.id" class="min-h-9 rounded-lg border px-3 text-xs font-medium transition-colors"
      :class="model === o.id ? 'border-accent/50 bg-accent/15 text-ink' : 'border-line text-ink-muted hover:border-line-strong hover:text-ink'" @click="model = o.id"
    >{{ o.label }}</button>
  </div>
</template>
