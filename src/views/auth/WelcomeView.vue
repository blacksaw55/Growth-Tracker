<script setup lang="ts">
import { CloudUpload, Download, Laptop, Loader2, RotateCcw, Sparkles } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import AuthShell from '@/components/auth/AuthShell.vue'
import AppButton from '@/components/common/AppButton.vue'
import { backupFile, downloadFile, hasProgress, summarize, type DataSummary, type ImportProgress, type TrackerData } from '@/services/cloud/accountSetup'
import { readDeviceData } from '@/services/cloud/deviceData'
import { createSupabaseTransport } from '@/services/cloud/supabaseTransport'
import { deviceDecisionKey, useAuthStore } from '@/stores/auth'
import { createInitialState as createFitness } from '@/stores/fitness'
import { createInitialState as createLearning } from '@/stores/learning'
import { createInitialState as createNutrition } from '@/stores/nutrition'
import { createDefaultPreferences } from '@/stores/preferences'
import { emptyJourney } from '@/types/journey'

/**
 * First sign-in on this device. Shows what this device holds (Preview mode)
 * and what the account holds, and asks before anything is copied. The
 * Preview data on this device is never changed.
 */
const auth = useAuthStore()
const setup = computed(() => auth.needsSetup)
const device = ref<Partial<TrackerData> | null>(null)
const deviceSummary = computed<DataSummary | null>(() => (device.value ? summarize(device.value) : null))
const deviceHasData = computed(() => !!deviceSummary.value && (hasProgress(deviceSummary.value) || Object.keys(device.value ?? {}).length > 0))
const busy = ref(false)
const progress = ref<ImportProgress | null>(null)
const error = ref<string | null>(null)
const backedUp = ref(false)
/** Shown after an import that had to resolve conflicts, before opening the dashboard. */
const resolved = ref<{ added: number; merged: number; notes: string[] } | null>(null)

const rows = (s: DataSummary) =>
  [
    ['Challenge started', s.challengeStart ?? '—'],
    ['Topics completed', s.topicsCompleted],
    ['Study sessions', `${s.studySessions} (${Math.round(s.studyMinutes / 6) / 10} h)`],
    ['Custom topics', s.customTopics],
    ['Workouts finished', s.workouts],
    ['Days with meals logged', s.nutritionDays],
    ['Water entries', s.waterEntries],
    ['Notes', s.notes],
    ['Weigh-ins', s.weighIns],
    ['Goals, measurements, photos and reviews', s.personalRecords],
    ['Custom foods', s.customFoods],
  ] as const

/** Complete data for writing: what this device has, defaults for anything missing. */
function withDefaults(partial: Partial<TrackerData>): TrackerData {
  const preferences = partial.preferences ?? { ...createDefaultPreferences(), profileName: auth.displayName || 'You' }
  return {
    preferences,
    learning: partial.learning ?? createLearning(),
    'daily-log': partial['daily-log'] ?? {},
    fitness: partial.fitness ?? createFitness(),
    nutrition: partial.nutrition ?? createNutrition(),
    weight: partial.weight ?? { entries: [] },
    journey: partial.journey ?? emptyJourney(),
  }
}

const openDashboard = () => window.location.assign('/')

function backup(): void {
  if (!device.value) return
  downloadFile(backupFile(device.value, 'preview-backup'))
  backedUp.value = true
}

async function run(kind: 'import' | 'fresh' | 'merge' | 'keep'): Promise<void> {
  const client = auth.client()
  const userId = auth.user?.id
  if (busy.value || !client || !userId) return
  busy.value = true
  error.value = null
  try {
    if (kind !== 'keep') {
      const { writeIntoAccount } = await import('@/services/cloud/accountSetup')
      const data = kind === 'fresh' ? withDefaults({}) : withDefaults(device.value ?? {})
      const result = await writeIntoAccount(createSupabaseTransport(client), userId, data, {
        // First set-up writes the settings too; adding to an existing account keeps its settings.
        includeProfile: !setup.value?.initialized,
        source: kind === 'fresh' ? 'defaults' : 'device_import',
        overlap: kind === 'merge' ? 'newer' : 'cloud',
        onProgress: (p) => (progress.value = p),
      })
      // Preview photos: their files are copied to this account's own storage on this device, then uploaded.
      const photoIds = kind === 'fresh' ? [] : data.journey.photos.map((p) => p.fileId)
      if (photoIds.length) {
        const [{ copyFiles }, { accountNamespace }] = await Promise.all([import('@/services/photos/photoFiles'), import('@/services/persistence')])
        await copyFiles('', accountNamespace(userId), photoIds)
      }
      if (result.notes.length) resolved.value = { added: result.added, merged: result.merged, notes: [...new Set(result.notes)] }
    }
    // Remember the choice for this account on this device (the Preview data itself is untouched).
    localStorage.setItem(deviceDecisionKey(userId), JSON.stringify({ choice: kind, at: new Date().toISOString() }))
    if (resolved.value) busy.value = false
    else window.location.assign('/')
  } catch (e) {
    error.value = `${e instanceof Error ? e.message : String(e)} Nothing on this device was changed — you can safely try again.`
    busy.value = false
  }
}

onMounted(async () => {
  device.value = await readDeviceData('')
  // A brand-new account and no Preview data here: set up the defaults straight away.
  if (setup.value && !setup.value.initialized && !setup.value.hasRows && !deviceHasData.value) await run('fresh')
})
</script>

<template>
  <AuthShell
    :title="setup?.initialized ? 'This device has Preview data' : 'Welcome to your account'"
    :description="setup?.initialized ? 'Your account already has data. Choose what to do with the data saved in this browser before you signed in.' : 'Your account is ready. Choose how to start.'"
  >
    <div v-if="!setup" class="text-sm text-ink-muted">Nothing to set up. <RouterLink to="/" class="text-accent hover:underline">Go to the dashboard</RouterLink></div>

    <div v-else-if="resolved" class="space-y-3">
      <p class="text-sm text-ink">Done — {{ resolved.added }} records added{{ resolved.merged ? `, ${resolved.merged} combined with your account` : '' }}. Everything was checked after saving.</p>
      <p class="text-xs text-ink-muted">A few things existed in both places. Here’s what was kept:</p>
      <ul class="max-h-64 list-disc space-y-1 overflow-y-auto pl-4 text-xs text-ink-muted">
        <li v-for="note in resolved.notes" :key="note">{{ note }}</li>
      </ul>
      <AppButton variant="primary" class="w-full" @click="openDashboard">Open my dashboard</AppButton>
    </div>

    <div v-else-if="busy" class="flex items-center gap-3 text-sm text-ink-muted" role="status" aria-live="polite">
      <Loader2 class="size-4 animate-spin" aria-hidden="true" />
      <span v-if="!progress || progress.step === 'reading'">Checking your account…</span>
      <span v-else-if="progress.step === 'writing'">Saving {{ progress.written }} of {{ progress.total }} records…</span>
      <span v-else-if="progress.step === 'verifying'">Checking every record arrived…</span>
      <span v-else>Done. Opening your dashboard…</span>
    </div>

    <template v-else>
      <p v-if="!setup.initialized && setup.hasRows" class="mb-4 rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
        A previous set-up didn’t finish. Running it again is safe — records already saved are not duplicated.
      </p>

      <div v-if="deviceSummary && deviceHasData" class="space-y-4">
        <div class="grid gap-3" :class="setup.initialized ? 'sm:grid-cols-2' : ''">
          <section class="rounded-lg border border-line bg-surface-2/40 p-3">
            <h2 class="mb-2 flex items-center gap-1.5 text-xs font-medium text-ink-muted"><Laptop class="size-3.5" aria-hidden="true" /> This device (Preview mode)</h2>
            <dl class="space-y-1 text-xs">
              <div v-for="[label, value] in rows(deviceSummary)" :key="label" class="flex justify-between gap-3"><dt class="text-ink-faint">{{ label }}</dt><dd class="tabular-nums text-ink">{{ value }}</dd></div>
            </dl>
          </section>
          <section v-if="setup.initialized" class="rounded-lg border border-line bg-surface-2/40 p-3">
            <h2 class="mb-2 flex items-center gap-1.5 text-xs font-medium text-ink-muted"><CloudUpload class="size-3.5" aria-hidden="true" /> Your account</h2>
            <dl class="space-y-1 text-xs">
              <div v-for="[label, value] in rows(setup.cloud)" :key="label" class="flex justify-between gap-3"><dt class="text-ink-faint">{{ label }}</dt><dd class="tabular-nums text-ink">{{ value }}</dd></div>
            </dl>
          </section>
        </div>

        <AppButton class="w-full" @click="backup"><Download /> {{ backedUp ? 'Backup downloaded — download again' : 'Download a backup of this device’s data (JSON)' }}</AppButton>

        <template v-if="!setup.initialized">
          <AppButton variant="primary" class="h-11 w-full sm:h-10" @click="run('import')"><CloudUpload /> Copy this device’s data into my account</AppButton>
          <AppButton class="w-full" @click="run('fresh')"><Sparkles /> Start fresh in my account</AppButton>
          <p class="text-[11px] text-ink-faint">Either way, the Preview data stays in this browser untouched — you can come back to it by signing out and choosing Preview mode.</p>
        </template>
        <template v-else>
          <AppButton variant="primary" class="h-11 w-full sm:h-10" @click="run('keep')">Keep my account’s data</AppButton>
          <AppButton class="w-full" @click="run('merge')"><CloudUpload /> Add this device’s records to my account</AppButton>
          <p class="text-[11px] text-ink-faint">
            Adding keeps everything in your account and adds what’s only on this device. For a record in both (e.g. the same topic), the more recently edited one is kept.
            Settings stay as they are in your account. The Preview data here is not changed.
          </p>
        </template>
      </div>

      <div v-else-if="!setup.initialized" class="space-y-3">
        <AppButton variant="primary" class="h-11 w-full sm:h-10" @click="run('fresh')"><Sparkles /> Set up my tracker</AppButton>
      </div>

      <div v-if="error" class="mt-4 space-y-2">
        <p class="text-xs text-red-300" role="alert">{{ error }}</p>
        <AppButton size="sm" @click="error = null"><RotateCcw /> Try again</AppButton>
      </div>
    </template>

    <template #footer>
      Signed in as {{ auth.user?.email }} · <button type="button" class="hover:text-ink-muted" @click="auth.signOut()">Sign out</button>
    </template>
  </AuthShell>
</template>
