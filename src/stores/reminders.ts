import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { nowMinutes, todayISO, useNow } from '@/composables/useNow'
import { KEY_PREFIX, storageNamespace } from '@/services/persistence'
import { defaultReminderSettings, dueReminders, type PlannedReminder, type ReminderSettings } from '@/services/reminders'
import { useDashboardStore } from '@/stores/dashboard'
import { useLearningStore } from '@/stores/learning'
import { useNutritionStore } from '@/stores/nutrition'
import { useWeightStore } from '@/stores/weight'

type Permission = NotificationPermission | 'unsupported'
const currentPermission = (): Permission => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)

/**
 * Optional reminders while the app is open. Settings belong to this device
 * (a small preference in localStorage), because so does the permission.
 */
export const useRemindersStore = defineStore('reminders', () => {
  const settingsKey = `${KEY_PREFIX}${storageNamespace()}reminders`
  const shownKey = `${KEY_PREFIX}${storageNamespace()}reminders-shown`
  const read = (): ReminderSettings => {
    const base = defaultReminderSettings()
    try {
      const saved = JSON.parse(localStorage.getItem(settingsKey) ?? '{}') as Partial<ReminderSettings>
      return { ...base, ...saved, enabled: { ...base.enabled, ...saved.enabled }, times: { ...base.times, ...saved.times }, quiet: { ...base.quiet, ...saved.quiet } }
    } catch {
      return base
    }
  }
  const settings = ref<ReminderSettings>(read())
  const permission = ref<Permission>(currentPermission())
  const visible = ref<PlannedReminder[]>([])

  watch(settings, (s) => {
    try {
      localStorage.setItem(settingsKey, JSON.stringify(s))
    } catch {
      /* Storage full: the settings still apply for this visit. */
    }
  }, { deep: true })

  /** Asks for permission. Only ever called from the switch in Settings. */
  async function setSystem(on: boolean): Promise<void> {
    if (on && currentPermission() === 'default') await Notification.requestPermission()
    permission.value = currentPermission()
    settings.value.system = on && permission.value === 'granted'
  }

  /** Marks reminders as shown and returns those no other tab has shown yet. */
  async function claim(due: PlannedReminder[]): Promise<PlannedReminder[]> {
    const take = () => {
      let shown: string[] = []
      try {
        shown = (JSON.parse(localStorage.getItem(shownKey) ?? '[]') as string[]).filter((id) => id.startsWith(todayISO.value))
      } catch { /* starts empty */ }
      const fresh = due.filter((r) => !shown.includes(r.id))
      if (fresh.length) localStorage.setItem(shownKey, JSON.stringify([...shown, ...fresh.map((r) => r.id)]))
      return fresh
    }
    return navigator.locks ? navigator.locks.request('mgt-reminders', take) : take()
  }

  async function check(): Promise<void> {
    if (!Object.values(settings.value.enabled).some(Boolean)) return
    const dashboard = useDashboardStore()
    const learning = useLearningStore()
    const nutrition = useNutritionStore()
    const planned = learning.plannedMinutesOn(todayISO.value)
    const due = dueReminders(settings.value, {
      date: todayISO.value,
      minutes: nowMinutes.value,
      items: dashboard.schedule.map((i) => ({
        id: i.id, time: i.time, title: i.title, detail: i.detail, completed: i.completed, optional: i.optional,
        kind: i.link?.kind === 'meal' ? 'meals' : i.link?.kind === 'workout' ? 'workout' : i.category === 'learning' ? 'study' : null,
      })),
      studyDone: planned === 0 || learning.todayStudySeconds >= planned * 60,
      waterReached: nutrition.waterToday.totalMl >= nutrition.waterToday.targetMl,
      weighedIn: useWeightStore().todayEntry !== null,
    })
    if (!due.length) return
    for (const reminder of await claim(due)) {
      if (settings.value.system && currentPermission() === 'granted' && document.visibilityState === 'hidden' && (await notify(reminder))) continue
      visible.value.push(reminder)
    }
  }

  async function notify(r: PlannedReminder): Promise<boolean> {
    try {
      const registration = await navigator.serviceWorker?.getRegistration()
      if (!registration?.active) return false
      await registration.showNotification(r.title, { body: r.body, tag: r.id, icon: '/icons/icon-192.png', data: { path: r.path } })
      return true
    } catch {
      return false
    }
  }

  const dismiss = (id: string) => (visible.value = visible.value.filter((r) => r.id !== id))

  /** Once the stores are loaded. Checks every 30 s, with the shared clock. */
  function start(): void {
    const now = useNow()
    watch([now, () => settings.value.enabled], () => void check(), { immediate: true, deep: true })
  }

  return { settings, permission, visible, setSystem, dismiss, check, start }
})
