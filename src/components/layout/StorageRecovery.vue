<script setup lang="ts">
import { TriangleAlert } from '@lucide/vue'
import { ref } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import { recoveryOwner } from '@/services/cloud/offlineAccount'
import { rawBackup } from '@/services/persistence'

/** Shown instead of the app when saved data can't be opened or moved. Nothing has been changed at this point. */
defineProps<{ message: string }>()
const reload = () => window.location.reload()
const failed = ref(false)
const owner = recoveryOwner()
async function backup(): Promise<void> {
  try {
    const { downloadFile } = await import('@/services/cloud/accountSetup')
    downloadFile({ name: `growth-tracker-${owner ? 'account' : 'preview'}-raw-backup-${new Date().toISOString().slice(0, 10)}.json`, contents: await rawBackup(owner) })
  } catch {
    failed.value = true
  }
}
</script>

<template>
  <main class="flex min-h-dvh items-center justify-center p-4">
    <div role="alert" class="w-full max-w-md rounded-xl border border-line bg-surface p-6 text-center">
      <TriangleAlert class="mx-auto size-6 text-warning" aria-hidden="true" />
      <h1 class="mt-3 text-base font-semibold text-ink">Your saved data couldn’t be opened</h1>
      <p class="mt-2 text-sm text-ink-muted">Nothing was deleted or replaced. The app stays closed so it can’t save over your progress.</p>
      <p class="mt-2 break-words text-xs text-ink-faint">{{ message }}</p>
      <div class="mt-5 flex flex-wrap justify-center gap-2">
        <AppButton variant="primary" @click="reload">Try again</AppButton>
        <AppButton @click="backup">Download a backup</AppButton>
      </div>
      <p class="mt-3 text-xs text-ink-faint">The backup holds only {{ owner ? 'the account signed in on this device' : 'Preview data' }}. Anything else saved here stays untouched.</p>
      <p v-if="failed" class="mt-3 text-xs text-red-300">The backup couldn’t be created. Close other tabs of this app and try again.</p>
    </div>
  </main>
</template>
