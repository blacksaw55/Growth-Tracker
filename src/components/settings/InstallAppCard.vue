<script setup lang="ts">
import { Check, Smartphone } from '@lucide/vue'
import AppButton from '@/components/common/AppButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { usePwaStore } from '@/stores/pwa'

const pwa = usePwaStore()
</script>

<template>
  <BaseCard title="Install app" description="Open Growth Tracker from your home screen or desktop, in its own window.">
    <p v-if="pwa.installState === 'installed'" class="flex items-center gap-2 text-sm text-ink"><Check class="size-4 text-success" aria-hidden="true" /> Installed.</p>
    <AppButton v-else-if="pwa.installState === 'ready'" variant="primary" @click="pwa.install()"><Smartphone /> Install app</AppButton>
    <template v-else-if="pwa.installState === 'ios'">
      <p class="text-sm text-ink-muted">On iPhone and iPad:</p>
      <ol class="mt-2 list-decimal space-y-1 pl-5 text-sm text-ink">
        <li>Open this page in Safari.</li>
        <li>Tap the Share button.</li>
        <li>Choose “Add to Home Screen”.</li>
        <li>Tap Add.</li>
      </ol>
      <p class="mt-3 text-xs text-ink-faint">The home-screen app keeps its own data. Sign in there to see your account, or export a backup from here first if you use Preview mode.</p>
    </template>
    <p v-else-if="pwa.installState === 'dismissed'" class="text-sm text-ink-muted">Not installed. You can still do it later from your browser’s menu.</p>
    <p v-else class="text-sm text-ink-muted">Your browser isn’t offering to install the app right now. It may already be installed, or the browser may not support it. Chrome and Edge do, on Android and on computers.</p>
  </BaseCard>
</template>
