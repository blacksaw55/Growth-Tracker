/** Installing the app, offline readiness and safe updates (see `src/sw.ts`). */
import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import type { Router } from 'vue-router'
import { deviceStorage } from '@/services/persistence'
import { useSyncStore } from '@/stores/sync'

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const UPDATE_CHECK_MS = 60 * 60 * 1000

export const usePwaStore = defineStore('pwa', () => {
  // ── Installing ─────────────────────────────────────────────────────────
  const promptEvent = shallowRef<InstallPromptEvent | null>(null)
  const installed = ref(false)
  /** You closed the browser's install window during this visit. It isn't shown again by the app. */
  const dismissed = ref(false)
  /** iPhone / iPad (iPadOS reports itself as a Mac with a touch screen). */
  const isIos = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))

  const installState = computed(() => {
    if (installed.value) return 'installed' as const
    if (promptEvent.value) return 'ready' as const
    if (isIos) return 'ios' as const
    return dismissed.value ? ('dismissed' as const) : ('unavailable' as const)
  })

  async function install(): Promise<void> {
    const event = promptEvent.value
    if (!event) return
    // A prompt can be used only once.
    promptEvent.value = null
    await event.prompt()
    if ((await event.userChoice).outcome === 'dismissed') dismissed.value = true
  }

  // ── Offline and updates ────────────────────────────────────────────────
  const supported = typeof navigator !== 'undefined' && 'serviceWorker' in navigator
  /** Every file of this version is stored on the device. */
  const offlineReady = ref(false)
  const waiting = shallowRef<ServiceWorker | null>(null)
  /** "Later" hides the notice until the next visit; Settings still offers the update. */
  const updateHidden = ref(false)
  /** Another tab updated the app: this one still runs the old version until it is reloaded. */
  const updatedElsewhere = ref(false)
  const updating = ref(false)
  let registration: ServiceWorkerRegistration | null = null
  let reloading = false

  async function saveEverything(): Promise<void> {
    // The page's own "being closed" handlers save every pending edit, timer and workout.
    window.dispatchEvent(new Event('pagehide'))
    useSyncStore().savePendingAll()
    await deviceStorage().settled()
  }

  async function reloadSafely(): Promise<void> {
    if (reloading) return
    reloading = true
    await saveEverything()
    window.location.reload()
  }

  async function update(): Promise<void> {
    if (updatedElsewhere.value) return reloadSafely()
    if (!waiting.value) return
    updating.value = true
    await saveEverything()
    // Takes over, then `controllerchange` below reloads this page once.
    waiting.value.postMessage({ type: 'SKIP_WAITING' })
  }

  async function checkForUpdate(): Promise<void> {
    if (navigator.onLine) await registration?.update().catch(() => undefined)
  }

  function watchRegistration(r: ServiceWorkerRegistration): void {
    registration = r
    offlineReady.value = r.active !== null
    const track = (worker: ServiceWorker | null) => {
      if (!worker) return
      const changed = () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) {
          waiting.value = worker
          updateHidden.value = false
        }
        if (worker.state === 'activated') offlineReady.value = true
      }
      worker.addEventListener('statechange', changed)
      changed()
    }
    track(r.waiting)
    track(r.installing)
    r.addEventListener('updatefound', () => track(r.installing))
  }

  /** Once, before the app mounts. */
  function start(router: Router): void {
    const standalone = window.matchMedia('(display-mode: standalone)')
    installed.value = standalone.matches || (navigator as { standalone?: boolean }).standalone === true
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault()
      promptEvent.value = event as InstallPromptEvent
    })
    window.addEventListener('appinstalled', () => {
      installed.value = true
      promptEvent.value = null
    })
    if (!supported || !import.meta.env.PROD) return

    let controlled = navigator.serviceWorker.controller !== null
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // The very first installation takes over nothing and needs no reload.
      if (!controlled) return void (controlled = true)
      if (updating.value) void reloadSafely()
      else {
        updatedElsewhere.value = true
        updateHidden.value = false
      }
    })
    navigator.serviceWorker.addEventListener('message', (event: MessageEvent<{ type?: string; path?: string }>) => {
      if (event.data?.type === 'open' && event.data.path) void router.push(event.data.path)
    })
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).then(watchRegistration, () => undefined)
    })
    setInterval(() => void checkForUpdate(), UPDATE_CHECK_MS)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void checkForUpdate()
    })
  }

  return {
    start, installState, dismissed, install,
    supported, offlineReady, checkForUpdate, update, updating, updateHidden, updatedElsewhere,
    updateAvailable: computed(() => waiting.value !== null || updatedElsewhere.value),
  }
})
