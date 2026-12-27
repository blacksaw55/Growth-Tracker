/// <reference lib="webworker" />
/**
 * Service worker: makes the app itself open without a connection.
 *
 * It stores ONLY the app's own built files (pages, scripts, styles, icons).
 * Requests to Supabase go straight to the network and are never stored, and
 * no address with a sign-in code or token is ever put in a cache. Your
 * tracker data is in IndexedDB, not here.
 */
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute, type PrecacheEntry } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (PrecacheEntry | string)[] }

// A new version downloads every file first; if one fails, the old version stays complete.
precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()

const shell = createHandlerBoundToURL('/index.html')
registerRoute(
  new NavigationRoute(async (context) => {
    // Links from emails and Google: always the network, with the app shell only as an offline fallback.
    if (/^\/auth\/(callback|reset)/.test(context.url.pathname)) {
      try {
        return await fetch(context.request)
      } catch {
        return shell(context)
      }
    }
    return shell(context)
  }),
)

// A new version waits until you choose "Update now".
self.addEventListener('message', (event) => {
  if ((event.data as { type?: string } | null)?.type === 'SKIP_WAITING') void self.skipWaiting()
})

// Background Sync (Chrome, Edge, Android): wakes open pages when the connection returns.
// The page does the syncing, because only it holds the session. If no page is open,
// the changes wait safely in IndexedDB until the app is opened.
self.addEventListener('sync', (event) => {
  const e = event as ExtendableEvent & { tag: string }
  if (e.tag !== 'mgt-sync') return
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((pages) => pages.forEach((p) => p.postMessage({ type: 'sync-now' }))))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const path = (event.notification.data as { path?: string } | null)?.path ?? '/'
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then(async (pages) => {
      const page = pages[0]
      if (page) {
        await page.focus()
        page.postMessage({ type: 'open', path })
      } else await self.clients.openWindow(path)
    }),
  )
})
