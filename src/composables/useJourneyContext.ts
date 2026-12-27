/** What the goals, milestones, achievements and reports are worked out from. */
import { computed } from 'vue'
import type { JourneyContext } from '@/services/journey/context'
import { useJourneyStore } from '@/stores/journey'
import { usePreferencesStore } from '@/stores/preferences'
import { useAnalytics } from './useAnalytics'

export function useJourneyContext() {
  const analytics = useAnalytics()
  const journey = useJourneyStore()
  const preferences = usePreferencesStore()
  const ctx = computed<JourneyContext>(() => ({
    source: analytics.source.value,
    days: analytics.days.value,
    pbEvents: analytics.pbEvents.value,
    goalHistory: preferences.goalHistory,
    journey: { goals: journey.goals, reviews: journey.reviews, measurements: journey.measurements, photos: journey.photos, reflections: journey.reflections },
  }))
  return { ...analytics, ctx }
}
