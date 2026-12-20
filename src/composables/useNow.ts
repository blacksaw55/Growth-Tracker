import { computed, getCurrentScope, onScopeDispose, readonly, ref, type Ref } from 'vue'
import { DEFAULT_TIME_ZONE, isoDateInZone, minutesOfDayInZone } from '@/utils/date'

const now = ref(new Date())
let subscribers = 0
let timer: ReturnType<typeof setInterval> | undefined

/**
 * The challenge's time zone (default Asia/Kolkata). Set by the preferences
 * store; every "today" in the app is the calendar date in this zone.
 */
export const timeZone = ref<string>(DEFAULT_TIME_ZONE)

/** Today's date (`YYYY-MM-DD`) in the challenge time zone. Rolls over at midnight while anything uses `useNow()`. */
export const todayISO = computed(() => isoDateInZone(now.value, timeZone.value))

/** Minutes since midnight, in the challenge time zone. */
export const nowMinutes = computed(() => minutesOfDayInZone(now.value, timeZone.value))

/** Calendar date (`YYYY-MM-DD`) of an instant, in the challenge time zone. */
export function dateInChallengeZone(instant: Date | string | number): string {
  return isoDateInZone(new Date(instant), timeZone.value)
}

/**
 * Shared, reactive "current time" ticking every 30 s.
 * One interval serves every component and store; it stops when the last one is disposed.
 */
export function useNow(): Readonly<Ref<Date>> {
  subscribers += 1
  if (timer === undefined) {
    now.value = new Date()
    timer = setInterval(() => {
      now.value = new Date()
    }, 30_000)
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      subscribers -= 1
      if (subscribers === 0 && timer !== undefined) {
        clearInterval(timer)
        timer = undefined
      }
    })
  }

  return readonly(now) as Readonly<Ref<Date>>
}
