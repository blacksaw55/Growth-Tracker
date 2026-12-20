<script setup lang="ts">
import { CircleCheck, CircleDashed, CircleDot } from '@lucide/vue'
import AppBadge from '@/components/common/AppBadge.vue'
import type { TopicStatus } from '@/types/learning'

defineProps<{ status: TopicStatus }>()

const CONFIG = {
  not_started: { label: 'Not started', tone: 'neutral', icon: CircleDashed },
  in_progress: { label: 'In progress', tone: 'accent', icon: CircleDot },
  completed: { label: 'Completed', tone: 'success', icon: CircleCheck },
} as const
</script>

<template>
  <AppBadge :tone="CONFIG[status].tone">
    <component :is="CONFIG[status].icon" aria-hidden="true" />
    {{ CONFIG[status].label }}
  </AppBadge>
</template>
