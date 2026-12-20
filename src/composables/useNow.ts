import { computed, getCurrentScope, onScopeDispose, readonly, ref, type Ref } from 'vue'
import { toISODate } from '@/utils/date'

const now = ref(new Date())
let subscribers = 0
let timer: ReturnType<typeof setInterval> | undefined

/** Today's local date (`YYYY-MM-DD`). Rolls over at midnight while anything uses `useNow()`. */
export const todayISO = computed(() => toISODate(now.value))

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
