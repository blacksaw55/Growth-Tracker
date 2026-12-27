/** Centimetres or inches, remembered on this device. Only changes how lengths are shown. */
import { ref, watch } from 'vue'
import type { LengthUnit } from '@/types/journey'

const KEY = 'my-growth-tracker:ui:length-unit'
const read = (): LengthUnit => {
  try {
    return localStorage.getItem(KEY) === 'in' ? 'in' : 'cm'
  } catch {
    return 'cm'
  }
}
const unit = ref<LengthUnit>(read())
watch(unit, (u) => {
  try {
    localStorage.setItem(KEY, u)
  } catch {
    // Only a display choice.
  }
})
export const useLengthUnit = () => unit
