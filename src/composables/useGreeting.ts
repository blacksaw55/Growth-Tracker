import { computed } from 'vue'
import { formatLongDate, formatShortDate, greetingFor, parseISODate } from '@/utils/date'
import { nowMinutes, todayISO, useNow } from './useNow'

/** Time-of-day greeting plus formatted dates (in the challenge time zone) that update as the clock moves. */
export function useGreeting() {
  const now = useNow()
  const today = computed(() => parseISODate(todayISO.value))
  return {
    now,
    greeting: computed(() => greetingFor(nowMinutes.value)),
    longDate: computed(() => formatLongDate(today.value)),
    shortDate: computed(() => formatShortDate(today.value)),
  }
}
