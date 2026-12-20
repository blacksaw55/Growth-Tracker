import type { Component } from 'vue'
import { BookOpen, Dumbbell, LayoutDashboard, Settings, TrendingUp } from '@lucide/vue'

export type AppRouteName = 'dashboard' | 'learning' | 'fitness' | 'progress' | 'settings'

export interface NavItem {
  name: AppRouteName
  label: string
  /** Shorter label for the mobile bottom bar. */
  shortLabel: string
  icon: Component
}

/** Single source of truth for the sidebar and the mobile bottom navigation. */
export const NAV_ITEMS: readonly NavItem[] = [
  { name: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  { name: 'learning', label: 'Learning', shortLabel: 'Learning', icon: BookOpen },
  { name: 'fitness', label: 'Fitness & Diet', shortLabel: 'Fitness', icon: Dumbbell },
  { name: 'progress', label: 'Progress', shortLabel: 'Progress', icon: TrendingUp },
  { name: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
]
