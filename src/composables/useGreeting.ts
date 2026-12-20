import { computed } from 'vue'
import { formatLongDate, formatShortDate, greetingFor } from '@/utils/date'
import { useNow } from './useNow'

/** Time-of-day greeting plus formatted dates that update as the clock moves. */
export function useGreeting() {
  const now = useNow()
  return {
    now,
    greeting: computed(() => greetingFor(now.value)),
    longDate: computed(() => formatLongDate(now.value)),
    shortDate: computed(() => formatShortDate(now.value)),
  }
}
