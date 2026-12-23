<script setup lang="ts">
import { Download, KeyRound, LogIn, LogOut, RefreshCw, Save, UserPlus } from '@lucide/vue'
import { storeToRefs } from 'pinia'
import { computed, ref, useId, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { buttonClass } from '@/components/common/button'
import SyncStatus from '@/components/common/SyncStatus.vue'
import { collectTrackerData } from '@/services/cloud/exportData'
import { useAuthStore } from '@/stores/auth'
import { useDashboardStore } from '@/stores/dashboard'
import { useFitnessStore } from '@/stores/fitness'
import { useLearningStore } from '@/stores/learning'
import { useNutritionStore } from '@/stores/nutrition'
import { usePreferencesStore } from '@/stores/preferences'
import { useSyncStore } from '@/stores/sync'
import { useWeightStore } from '@/stores/weight'

/** Account: profile, sign-in method, sync status, export, sign out — or how to create one in Preview mode. */
const auth = useAuthStore()
const sync = useSyncStore()
const preferences = usePreferencesStore()
const { lastSyncedAt, overall, lastError } = storeToRefs(sync)
const nameId = useId()
const name = ref(preferences.profile.name)
watch(() => preferences.profile.name, (n) => (name.value = n))
const message = ref<{ ok: boolean; text: string } | null>(null)
const exporting = ref(false)
const exportError = ref<string | null>(null)
const stores = {
  preferences,
  learning: useLearningStore(),
  dashboard: useDashboardStore(),
  fitness: useFitnessStore(),
  nutrition: useNutritionStore(),
  weight: useWeightStore(),
}
const signingOut = ref(false)

const providerLabel = computed(() => ({ email: 'Email and password', google: 'Google' })[auth.provider] ?? auth.provider)
const lastSync = computed(() => (lastSyncedAt.value ? new Date(lastSyncedAt.value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not yet'))

function saveName(): void {
  const result = preferences.setProfileName(name.value)
  message.value = result.ok ? { ok: true, text: auth.mode === 'account' ? 'Saved and syncing to your other devices.' : 'Saved.' } : { ok: false, text: result.error }
}

/**
 * Everything you see right now — including changes from your other devices
 * and changes not sent yet — as JSON. Pending changes are saved first.
 */
async function exportData(): Promise<void> {
  exporting.value = true
  exportError.value = null
  try {
    sync.savePendingAll()
    if (auth.mode === 'account') await Promise.race([sync.flushAll(), new Promise((r) => setTimeout(r, 3000))])
    const { backupFile, downloadFile } = await import('@/services/cloud/accountSetup')
    downloadFile(backupFile(collectTrackerData(stores), auth.mode === 'account' ? 'account-export' : 'preview-export'))
  } catch (error) {
    exportError.value = error instanceof Error ? error.message : String(error)
  } finally {
    exporting.value = false
  }
}

async function signOut(): Promise<void> {
  signingOut.value = true
  await auth.signOut()
}
</script>

<template>
  <BaseCard title="Account" :description="auth.mode === 'account' ? 'Signed in — your tracker syncs across your devices.' : 'Preview mode — your data is saved in this browser only.'">
    <div v-if="auth.mode === 'account'" class="space-y-5">
      <dl class="grid gap-3 text-sm sm:grid-cols-2">
        <div><dt class="text-xs text-ink-faint">Email</dt><dd class="truncate text-ink">{{ auth.user?.email }}</dd></div>
        <div><dt class="text-xs text-ink-faint">Signed in with</dt><dd class="text-ink">{{ providerLabel }}</dd></div>
        <div><dt class="text-xs text-ink-faint">Sync</dt><dd class="flex flex-wrap items-center gap-2"><SyncStatus /><span v-if="overall === 'synced'" class="text-xs text-ink-faint">All changes saved</span></dd></div>
        <div><dt class="text-xs text-ink-faint">Last successful sync</dt><dd class="text-ink">{{ lastSync }}</dd></div>
      </dl>
      <p v-if="lastError" class="text-xs text-red-300" role="alert">{{ lastError }}</p>

      <form class="flex flex-wrap items-end gap-2" @submit.prevent="saveName">
        <div class="min-w-48 flex-1">
          <label :for="nameId" class="mb-1.5 block text-xs font-medium text-ink-muted">Profile name</label>
          <input :id="nameId" v-model="name" type="text" maxlength="60" autocomplete="name" class="field-input" />
        </div>
        <AppButton type="submit"><Save /> Save name</AppButton>
      </form>
      <p v-if="message" class="-mt-3 text-xs" :class="message.ok ? 'text-success' : 'text-red-300'" :role="message.ok ? 'status' : 'alert'">{{ message.text }}</p>

      <div class="flex flex-wrap gap-2">
        <AppButton @click="sync.syncNow()"><RefreshCw /> Sync now</AppButton>
        <RouterLink v-if="auth.provider === 'email'" :to="{ name: 'reset-password' }" :class="buttonClass('secondary', 'md')"><KeyRound /> Change password</RouterLink>
        <AppButton :disabled="exporting" @click="exportData"><Download /> {{ exporting ? 'Preparing…' : 'Export my data (JSON)' }}</AppButton>
        <AppButton variant="ghost" :disabled="signingOut" @click="signOut"><LogOut /> {{ signingOut ? 'Signing out…' : 'Sign out' }}</AppButton>
      </div>
      <p v-if="exportError" class="text-xs text-red-300" role="alert">{{ exportError }}</p>
      <p class="text-[11px] text-ink-faint">
        Signing out sends any pending changes first. Changes that couldn’t be sent stay on this device for this account and sync at your next sign-in.
        To delete your account and all its data, use Supabase › Authentication › Users (see README).
      </p>
    </div>

    <div v-else class="space-y-4">
      <form class="flex flex-wrap items-end gap-2" @submit.prevent="saveName">
        <div class="min-w-48 flex-1">
          <label :for="nameId" class="mb-1.5 block text-xs font-medium text-ink-muted">Profile name</label>
          <input :id="nameId" v-model="name" type="text" maxlength="60" autocomplete="name" class="field-input" />
        </div>
        <AppButton type="submit"><Save /> Save name</AppButton>
      </form>
      <p v-if="message" class="-mt-2 text-xs" :class="message.ok ? 'text-success' : 'text-red-300'" :role="message.ok ? 'status' : 'alert'">{{ message.text }}</p>
      <div v-if="auth.configured" class="flex flex-wrap gap-2">
        <RouterLink :to="{ name: 'register' }" :class="buttonClass('primary', 'md')"><UserPlus /> Create an account</RouterLink>
        <RouterLink :to="{ name: 'login' }" :class="buttonClass('secondary', 'md')"><LogIn /> Sign in</RouterLink>
      </div>
      <p v-else class="text-xs text-ink-faint">Accounts and sync aren’t configured for this copy of the app (see README › Supabase setup).</p>
      <AppButton :disabled="exporting" @click="exportData"><Download /> {{ exporting ? 'Preparing…' : 'Export my data (JSON)' }}</AppButton>
      <p v-if="exportError" class="text-xs text-red-300" role="alert">{{ exportError }}</p>
      <p class="text-[11px] text-ink-faint">When you sign in, you’ll be asked whether to copy this browser’s data into your account. It is never copied without asking, and it stays here either way.</p>
    </div>
  </BaseCard>
</template>
