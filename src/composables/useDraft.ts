/** Saves what you type a moment after you stop, and at once when you leave or close the page. */
import { onBeforeUnmount, onMounted, ref } from 'vue'

export function useDraft(save: () => void, delay = 700) {
  const dirty = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined
  function flush(): void {
    clearTimeout(timer)
    if (!dirty.value) return
    dirty.value = false
    save()
  }
  function touch(): void {
    dirty.value = true
    clearTimeout(timer)
    timer = setTimeout(flush, delay)
  }
  const onHide = () => { if (document.visibilityState === 'hidden') flush() }
  onMounted(() => {
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', flush)
  })
  onBeforeUnmount(() => {
    flush()
    document.removeEventListener('visibilitychange', onHide)
    window.removeEventListener('pagehide', flush)
  })
  return { dirty, touch, flush }
}
