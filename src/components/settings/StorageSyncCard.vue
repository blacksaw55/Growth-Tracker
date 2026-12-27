<script setup lang="ts">
import { Archive, Download, RefreshCw, ShieldCheck } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { useDataExport } from '@/composables/useDataExport'
import { deviceStorage, migrationState, rawBackup, storageNamespace } from '@/services/persistence'
import { useAuthStore } from '@/stores/auth'
import { usePwaStore } from '@/stores/pwa'
import { useSyncStore } from '@/stores/sync'

/** Where the data is, whether it is safe, and backups. Nothing here can delete anything. */
const auth = useAuthStore()
const sync = useSyncStore()
const pwa = usePwaStore()
const { exporting, exportError, exportData } = useDataExport()
const version = __APP_VERSION__

const usage = ref<{ used: number; quota: number } | null>(null)
const persisted = ref<boolean | null>(null)
const note = ref<string | null>(null)
onMounted(async () => {
  try {
    const e = await navigator.storage?.estimate?.()
    if (e?.usage !== undefined && e.quota) usage.value = { used: e.usage, quota: e.quota }
    persisted.value = (await navigator.storage?.persisted?.()) ?? null
  } catch { /* Not supported here. */ }
})
const size = (bytes: number) => (bytes < 1024 ** 2 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : bytes < 1024 ** 3 ? `${(bytes / 1024 ** 2).toFixed(1)} MB` : `${(bytes / 1024 ** 3).toFixed(1)} GB`)
const account = computed(() => auth.mode === 'account')
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not yet')
const moved = migrationState()

const rows = computed(() => [
  ['Mode', account.value ? 'Account (syncs to your devices)' : 'Preview (this browser only)'],
  ['Connection', sync.online ? 'Online' : 'Offline'],
  ...(account.value ? [['Last successful sync', when(sync.lastSyncedAt)], ['Changes waiting to sync', sync.pendingChanges ? String(sync.pendingChanges) : 'None']] : []),
  ['Works offline', pwa.offlineReady ? 'Yes, all pages are stored' : pwa.supported ? 'Not yet. Ready after one online visit to the published app' : 'Not supported by this browser'],
  ['Installed', pwa.installState === 'installed' ? 'Yes, running as an app' : 'Not running as an installed app'],
  ['Saved in', deviceStorage().kind === 'indexeddb' ? 'This device’s app database (IndexedDB)' : 'Browser storage (localStorage)'],
  ['Space used', usage.value ? `${size(usage.value.used)} of about ${size(usage.value.quota)} available` : 'Not reported by this browser'],
  ['App version', `${version}${pwa.updateAvailable ? ' (update available)' : ''}`],
] as [string, string][])

async function protect(): Promise<void> {
  persisted.value = await navigator.storage.persist()
  note.value = persisted.value ? 'Done. The browser won’t clear this data to free up space.' : 'The browser said no for now. Installing the app usually helps. Your data is still saved.'
}
async function downloadRaw(): Promise<void> {
  const { downloadFile } = await import('@/services/cloud/accountSetup')
  // A change that can't be saved right now is shown elsewhere; back up what is stored.
  await deviceStorage().settled().catch(() => undefined)
  const scope = storageNamespace()
  downloadFile({ name: `growth-tracker-${scope ? 'account' : 'preview'}-raw-backup-${new Date().toISOString().slice(0, 10)}.json`, contents: await rawBackup(scope) })
}
</script>

<template>
  <BaseCard title="Storage and sync" description="Where your data is kept, and backups.">
    <dl class="grid gap-3 text-sm sm:grid-cols-2">
      <div v-for="[label, value] in rows" :key="label" class="min-w-0"><dt class="text-xs text-ink-faint">{{ label }}</dt><dd class="break-words text-ink">{{ value }}</dd></div>
    </dl>
    <div class="mt-5 flex flex-wrap gap-2">
      <AppButton v-if="account" :disabled="!sync.online" @click="sync.syncNow()"><RefreshCw /> Sync now</AppButton>
      <AppButton v-if="pwa.updateAvailable" variant="primary" :disabled="pwa.updating" @click="pwa.update()">Update now</AppButton>
      <AppButton :disabled="exporting" @click="exportData"><Download /> {{ exporting ? 'Preparing…' : 'Export backup (JSON)' }}</AppButton>
      <AppButton @click="downloadRaw"><Archive /> {{ account ? 'Raw account backup' : 'Raw Preview backup' }}</AppButton>
      <AppButton v-if="persisted === false" @click="protect"><ShieldCheck /> Protect from clean-up</AppButton>
    </div>
    <p v-if="exportError" class="mt-2 text-xs text-red-300" role="alert">{{ exportError }}</p>
    <p v-if="note" class="mt-2 text-xs text-ink-muted" role="status">{{ note }}</p>
    <p class="mt-3 text-[11px] text-ink-faint">
      The raw backup holds everything {{ account ? 'this account has' : 'Preview mode has' }} stored on this device, including unsent changes. Other accounts’ data, passwords and sign-in tokens are never included.
      <template v-if="moved?.records">Your earlier browser data was moved here on {{ when(moved.at) }} and checked; the original copy was kept.</template>
      Backups hold the details of your progress photos, not the pictures.
      Clearing this site’s data in your browser removes changes that haven’t synced yet, so export a backup first.
    </p>
  </BaseCard>
</template>
