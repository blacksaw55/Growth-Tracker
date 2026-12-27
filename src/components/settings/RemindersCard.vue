<script setup lang="ts">
import { computed, useId } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { REMINDER_KINDS } from '@/services/reminders'
import { usePreferencesStore } from '@/stores/preferences'
import { useRemindersStore } from '@/stores/reminders'

const reminders = useRemindersStore()
const preferences = usePreferencesStore()
const id = useId()
const TIMED = ['morning', 'weight', 'evening'] as const
const timed = (kind: string): kind is (typeof TIMED)[number] => (TIMED as readonly string[]).includes(kind)
const permissionNote = computed(() => {
  if (reminders.permission === 'unsupported') return 'This browser can’t show system notifications. Reminders still appear inside the app.'
  if (reminders.permission === 'denied') return 'Notifications are blocked for this site. Allow them in your browser’s site settings to use this.'
  return 'Shown when the app is open but in the background.'
})
</script>

<template>
  <BaseCard title="Reminders" :description="`Off until you turn them on. Times use ${preferences.challengeSettings.timeZone}. Set separately on each device.`">
    <ul class="divide-y divide-line">
      <li v-for="k in REMINDER_KINDS" :key="k.kind" class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5">
        <label :for="`${id}-${k.kind}`" class="flex min-h-9 min-w-0 flex-1 cursor-pointer items-center gap-3">
          <input :id="`${id}-${k.kind}`" v-model="reminders.settings.enabled[k.kind]" type="checkbox" class="size-5 shrink-0 accent-accent" />
          <span class="min-w-0"><span class="block text-sm text-ink">{{ k.label }}</span><span class="block text-xs text-ink-faint">{{ k.hint }}</span></span>
        </label>
        <input v-if="timed(k.kind)" v-model="reminders.settings.times[k.kind]" type="time" required class="field-input w-32!" :aria-label="`${k.label} time`" :disabled="!reminders.settings.enabled[k.kind]" />
        <select v-else-if="k.kind === 'water'" v-model.number="reminders.settings.waterEveryMinutes" class="field-input w-32!" aria-label="How often" :disabled="!reminders.settings.enabled.water">
          <option :value="60">Every hour</option><option :value="90">Every 90 min</option><option :value="120">Every 2 hours</option><option :value="180">Every 3 hours</option>
        </select>
      </li>
    </ul>
    <div class="mt-4 space-y-4 border-t border-line pt-4">
      <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label class="flex min-h-9 cursor-pointer items-center gap-3 text-sm text-ink"><input v-model="reminders.settings.quiet.enabled" type="checkbox" class="size-5 accent-accent" /> Quiet hours</label>
        <span class="flex items-center gap-2 text-xs text-ink-muted">
          <input v-model="reminders.settings.quiet.from" type="time" required class="field-input w-32!" aria-label="Quiet from" :disabled="!reminders.settings.quiet.enabled" /> to
          <input v-model="reminders.settings.quiet.to" type="time" required class="field-input w-32!" aria-label="Quiet until" :disabled="!reminders.settings.quiet.enabled" />
        </span>
      </div>
      <div>
        <label class="flex min-h-9 items-center gap-3 text-sm text-ink">
          <input type="checkbox" class="size-5 accent-accent" :checked="reminders.settings.system" :disabled="reminders.permission === 'unsupported' || reminders.permission === 'denied'" @change="reminders.setSystem(($event.target as HTMLInputElement).checked)" />
          Also show system notifications
        </label>
        <p class="text-xs text-ink-faint">{{ permissionNote }}</p>
      </div>
      <p class="rounded-lg border border-line bg-surface-2/40 px-3 py-2 text-xs text-ink-muted">Reminders only work while the app is open. When it is fully closed, nothing can be sent.</p>
    </div>
  </BaseCard>
</template>
