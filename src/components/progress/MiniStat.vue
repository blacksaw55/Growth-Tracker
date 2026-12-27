<script setup lang="ts">
defineProps<{ label: string; value: string; hint?: string }>()
</script>

<template>
  <div class="min-w-0 rounded-lg border border-line bg-surface-2/40 p-3">
    <dt class="text-[11px] text-ink-muted">{{ label }}</dt>
    <dd class="mt-1 break-words text-lg font-semibold tabular-nums text-ink">{{ value }}</dd>
    <dd v-if="hint" class="mt-0.5 text-[11px] text-ink-faint">{{ hint }}</dd>
  </div>
</template>
