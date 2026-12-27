<script setup lang="ts">
import { BellRing, X } from '@lucide/vue'
import AppButton from '@/components/common/AppButton.vue'
import { usePwaStore } from '@/stores/pwa'
import { useRemindersStore } from '@/stores/reminders'

/** Quiet notices above the bottom navigation: a new version, and reminders. They never cover a dialog or take focus. */
const pwa = usePwaStore()
const reminders = useRemindersStore()
</script>

<template>
  <div class="pointer-events-none fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 flex flex-col items-center gap-2 px-4 lg:bottom-6 lg:items-end lg:px-6" role="status" aria-live="polite">
    <div v-for="r in reminders.visible.slice(-3)" :key="r.id" class="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border border-line-strong bg-surface-2 p-3 shadow-xl shadow-black/50">
      <BellRing class="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
      <RouterLink :to="r.path" class="min-w-0 flex-1" @click="reminders.dismiss(r.id)"><span class="block text-sm font-medium text-ink">{{ r.title }}</span><span class="block break-words text-xs text-ink-muted">{{ r.body }}</span></RouterLink>
      <button type="button" class="-m-1 rounded-md p-2 text-ink-faint hover:text-ink" :aria-label="`Dismiss: ${r.title}`" @click="reminders.dismiss(r.id)"><X class="size-4" /></button>
    </div>
    <div v-if="pwa.updateAvailable && !pwa.updateHidden" class="pointer-events-auto w-full max-w-sm rounded-xl border border-line-strong bg-surface-2 p-3 shadow-xl shadow-black/50">
      <p class="text-sm text-ink">{{ pwa.updatedElsewhere ? 'Growth Tracker was updated in another tab. Reload this one to continue with the new version.' : 'A new version of Growth Tracker is available.' }}</p>
      <div class="mt-2 flex justify-end gap-2">
        <AppButton size="sm" variant="ghost" class="min-h-9" @click="pwa.updateHidden = true">Later</AppButton>
        <AppButton size="sm" variant="primary" class="min-h-9" :disabled="pwa.updating" @click="pwa.update()">{{ pwa.updating ? 'Updating…' : pwa.updatedElsewhere ? 'Reload' : 'Update now' }}</AppButton>
      </div>
    </div>
  </div>
</template>
