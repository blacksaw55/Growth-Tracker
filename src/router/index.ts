import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { signedOutRedirect } from './signedOutStart'

declare module 'vue-router' {
  interface RouteMeta {
    title: string
    /** Full-screen page without the app layout (sign-in, welcome). */
    bare?: boolean
    /** Only for signed-out visitors (sign in, register, forgot password). */
    guestOnly?: boolean
  }
}

/** Chrome and Edge, Firefox, Safari. */
export const isMissingPageFile = (error: unknown): boolean =>
  error instanceof Error && /dynamically imported module|importing a module script failed|unable to preload css/i.test(error.message)

const APP_NAME = 'My Growth Tracker'

const routes: RouteRecordRaw[] = [
  { path: '/', name: 'dashboard', component: () => import('@/views/DashboardView.vue'), meta: { title: 'Dashboard' } },
  { path: '/learning', name: 'learning', component: () => import('@/views/LearningView.vue'), meta: { title: 'Learning' } },
  { path: '/fitness', name: 'fitness', component: () => import('@/views/FitnessView.vue'), meta: { title: 'Fitness & Diet' } },
  { path: '/progress', name: 'progress', component: () => import('@/views/ProgressView.vue'), meta: { title: 'Progress' } },
  { path: '/settings', name: 'settings', component: () => import('@/views/SettingsView.vue'), meta: { title: 'Settings' } },
  { path: '/auth/login', name: 'login', component: () => import('@/views/auth/LoginView.vue'), meta: { title: 'Sign in', bare: true, guestOnly: true } },
  { path: '/auth/register', name: 'register', component: () => import('@/views/auth/RegisterView.vue'), meta: { title: 'Create account', bare: true, guestOnly: true } },
  { path: '/auth/forgot', name: 'forgot-password', component: () => import('@/views/auth/ForgotPasswordView.vue'), meta: { title: 'Reset password', bare: true, guestOnly: true } },
  { path: '/auth/reset', name: 'reset-password', component: () => import('@/views/auth/ResetPasswordView.vue'), meta: { title: 'New password', bare: true } },
  { path: '/auth/callback', name: 'auth-callback', component: () => import('@/views/auth/AuthCallbackView.vue'), meta: { title: 'Signing in', bare: true } },
  { path: '/welcome', name: 'welcome', component: () => import('@/views/auth/WelcomeView.vue'), meta: { title: 'Welcome', bare: true } },
  // Unknown URLs fall back to the dashboard instead of a blank page.
  { path: '/:pathMatch(.*)*', redirect: '/' },
]

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

// Nothing renders until sign-in is known (no flash of Preview or another account's data).
router.beforeEach(async (to) => {
  const auth = useAuthStore()
  await auth.whenReady()
  if (auth.mode === 'account') {
    if (to.meta.guestOnly) return { name: 'dashboard' }
    if (auth.needsSetup && !to.meta.bare) return { name: 'welcome' }
  }
  // Signed out: sign-in comes first, unless Preview mode was chosen in this browser.
  return signedOutRedirect(to, auth) ?? true
})

// A page's file can be gone after a new version was published (only before the app is stored for
// offline use). Load the new version at the page you asked for, once; closing the page saves everything.
const RELOAD_KEY = 'my-growth-tracker:page-reload'
router.onError((error: unknown, to) => {
  if (!isMissingPageFile(error) || !navigator.onLine) return
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOAD_KEY) ?? 0) < 30_000) return
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
  } catch {
    return
  }
  window.location.assign(to.fullPath)
})

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} · ${APP_NAME}` : APP_NAME
})
