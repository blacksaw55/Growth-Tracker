<script setup lang="ts">
import { Flame } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import AppBadge from '@/components/common/AppBadge.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import PreviewModeBadge from '@/components/common/PreviewModeBadge.vue'
import { useGreeting } from '@/composables/useGreeting'
import { useDashboardStore } from '@/stores/dashboard'

const { greeting, longDate } = useGreeting()
const { profile, challenge } = storeToRefs(useDashboardStore())
</script>

<template>
  <PageHeader
    :eyebrow="longDate"
    :title="`${greeting}, ${profile.name}!`"
    description="Here’s your plan for today. Small steps, every single day."
  >
    <AppBadge tone="accent">
      <Flame />
      {{ challenge.totalDays }}-day challenge · Day {{ challenge.currentDay }}
    </AppBadge>
    <PreviewModeBadge />
  </PageHeader>
</template>
