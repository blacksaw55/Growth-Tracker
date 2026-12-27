<script setup lang="ts">
import { CloudOff, RefreshCw } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed } from 'vue'
import { useSyncStore } from '@/stores/sync'

/** Subtle sync state for a signed-in account: Synced · Saving · Pending changes · Offline · Sync failed — Retry. */
const sync = useSyncStore()
const { overall, pendingChanges, lastError, lastSyncedAt } = storeToRefs(sync)

const view = computed(() => {
  switch (overall.value) {
    case 'synced':
      return { label: 'Synced', dot: 'bg-success', tone: 'text-ink-faint' }
    case 'saving':
      return { label: 'Saving…', dot: 'bg-accent animate-pulse', tone: 'text-ink-faint' }
    case 'pending':
      return { label: `Pending changes${pendingChanges.value ? ` (${pendingChanges.value})` : ''}`, dot: 'bg-warning', tone: 'text-ink-muted' }
    case 'offline':
      return { label: `Offline — saved on this device${pendingChanges.value ? ` (${pendingChanges.value} to send)` : ''}`, dot: 'bg-warning', tone: 'text-warning' }
    case 'error':
      return { label: 'Sync failed', dot: 'bg-red-400', tone: 'text-red-300' }
    default:
      return null
  }
})
const title = computed(() => [lastError.value, lastSyncedAt.value ? `Last synced ${new Date(lastSyncedAt.value).toLocaleString('en-IN')}` : null].filter(Boolean).join(' · '))
</script>

<template>
  <span v-if="view" class="inline-flex items-center gap-1.5 text-xs" :class="view.tone" :title="title" role="status" aria-live="polite">
    <CloudOff v-if="overall === 'offline'" class="size-3.5" aria-hidden="true" />
    <span v-else class="size-1.5 rounded-full" :class="view.dot" aria-hidden="true" />
    <span class="hidden sm:inline">{{ view.label }}</span>
    <span class="sr-only sm:hidden">{{ view.label }}</span>
    <button v-if="overall === 'error' || overall === 'offline'" type="button" class="inline-flex items-center gap-1 rounded px-1 text-accent hover:underline" @click="sync.syncNow()">
      <RefreshCw class="size-3" aria-hidden="true" /> Retry
    </button>
  </span>
</template>
