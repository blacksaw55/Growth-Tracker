import { STATE_LABEL, UNIT_LABEL } from '@/data/foods'
import { itemNutrients } from '@/services/nutrition'
import type { FoodItem, LoggedFood, NutrientTotals } from '@/types/nutrition'

const fmt = (n: number) => Math.round(n).toLocaleString('en-IN')

/** `≈ 1,240 kcal`, with a note when some foods have no estimate. */
export function formatKcal(totals: NutrientTotals): string {
  return `≈ ${fmt(totals.kcal)} kcal`
}

export function formatProtein(grams: number): string {
  return `${Math.round(grams)} g`
}

/** `60 g dry`, `250 ml`, `3 pcs`, `1 bowl`. */
export function formatAmount(item: Pick<LoggedFood, 'quantity' | 'unit' | 'state'> & { pieceLabel?: string }): string {
  const state = STATE_LABEL[item.state]
  if (item.unit === 'piece') {
    const noun = item.pieceLabel?.includes('bowl') ? 'bowl' : item.pieceLabel?.includes('slice') ? 'slice' : 'pc'
    return `${item.quantity} ${noun}${item.quantity === 1 || noun === 'pc' ? '' : 's'}`
  }
  return `${item.quantity} ${UNIT_LABEL[item.unit]}${state ? ` ${state === 'raw / dry' ? 'dry' : state}` : ''}`
}

/** `≈ 232 kcal · 13 g protein`, or "not estimated". */
export function formatItemNutrients(item: LoggedFood): string {
  const n = itemNutrients(item)
  if (n.kcal === null || n.proteinG === null) return 'not estimated'
  return `≈ ${fmt(n.kcal)} kcal · ${n.proteinG.toFixed(n.proteinG < 10 ? 1 : 0)} g protein${item.userEstimate ? ' · your estimate' : ''}`
}

/** `per 100 g (dry)` / `per piece (1 medium ≈ 118 g)`. */
export function formatPer(food: Pick<FoodItem, 'unit' | 'state' | 'pieceLabel'>): string {
  if (food.unit === 'piece') return `per ${food.pieceLabel ?? 'piece'}`
  const state = STATE_LABEL[food.state]
  return `per 100 ${food.unit}${state ? ` ${state}` : ''}`
}

export function estimatedNote(count: number): string {
  return count ? `${count} item${count === 1 ? '' : 's'} from your PG estimates (rougher)` : ''
}

export function unknownNote(count: number): string {
  return count ? `${count} PG item${count === 1 ? '' : 's'} not estimated (unknown recipe or portion)` : ''
}
