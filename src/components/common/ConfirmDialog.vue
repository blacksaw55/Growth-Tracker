<script setup lang="ts">
import AppButton from './AppButton.vue'
import BaseDialog from './BaseDialog.vue'

/** Asks before a destructive (or easy-to-regret) action. */
withDefaults(
  defineProps<{ open: boolean; title: string; description: string; confirmLabel?: string; tone?: 'danger' | 'primary' }>(),
  { confirmLabel: 'Delete', tone: 'danger' },
)
const emit = defineEmits<{ confirm: []; close: [] }>()
</script>

<template>
  <BaseDialog :open="open" :title="title" @close="emit('close')">
    <p class="text-sm text-ink-muted">{{ description }}</p>
    <template #footer>
      <AppButton variant="ghost" @click="emit('close')">Cancel</AppButton>
      <AppButton :variant="tone" @click="emit('confirm')">{{ confirmLabel }}</AppButton>
    </template>
  </BaseDialog>
</template>
