import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'

/** `Date.now()` refreshed every second while the component is mounted (for live clocks). */
export function useTicker(intervalMs = 1000): Readonly<Ref<number>> {
  const now = ref(Date.now())
  let timer: ReturnType<typeof setInterval> | undefined
  onMounted(() => {
    timer = setInterval(() => (now.value = Date.now()), intervalMs)
  })
  onBeforeUnmount(() => clearInterval(timer))
  return now
}
