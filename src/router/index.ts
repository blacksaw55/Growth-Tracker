import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import DashboardView from '@/views/DashboardView.vue'

declare module 'vue-router' {
  interface RouteMeta {
    title: string
  }
}

const APP_NAME = 'My Growth Tracker'

const routes: RouteRecordRaw[] = [
  { path: '/', name: 'dashboard', component: DashboardView, meta: { title: 'Dashboard' } },
  { path: '/learning', name: 'learning', component: () => import('@/views/LearningView.vue'), meta: { title: 'Learning' } },
  { path: '/fitness', name: 'fitness', component: () => import('@/views/FitnessView.vue'), meta: { title: 'Fitness & Diet' } },
  { path: '/progress', name: 'progress', component: () => import('@/views/ProgressView.vue'), meta: { title: 'Progress' } },
  { path: '/settings', name: 'settings', component: () => import('@/views/SettingsView.vue'), meta: { title: 'Settings' } },
  // Unknown URLs fall back to the dashboard instead of a blank page.
  { path: '/:pathMatch(.*)*', redirect: '/' },
]

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} · ${APP_NAME}` : APP_NAME
})
