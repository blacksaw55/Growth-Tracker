/**
 * Dashboard checklist ⇄ public.routine_checks: one row per ticked item per
 * day. Gym, recovery, meals and study are not here — they are stored by
 * their own stores (single source of truth).
 */
import type { DailyLogMap } from '@/types/dashboard'
import { date, ordered, rec, str, type CloudRecord, type StoreMapper } from '../rows'

export const dashboardMapper: StoreMapper<DailyLogMap> = {
  tables: ['routine_checks'],
  encode: (logs) => {
    const records: CloudRecord[] = []
    for (const [day, log] of Object.entries(logs)) {
      log.completedItemIds.forEach((key, i) => records.push(rec('routine_checks', `${day}|item|${key}`, { log_date: day, item_key: key, kind: 'item' }, i)))
      log.completedMealIds.forEach((key, i) => records.push(rec('routine_checks', `${day}|meal_legacy|${key}`, { log_date: day, item_key: key, kind: 'meal_legacy' }, i)))
    }
    return records
  },
  decode: (rows) => {
    const logs: DailyLogMap = {}
    for (const r of ordered(rows.routine_checks)) {
      const log = (logs[date(r.log_date)] ??= { completedItemIds: [], completedMealIds: [] })
      ;(r.kind === 'meal_legacy' ? log.completedMealIds : log.completedItemIds).push(str(r.item_key))
    }
    return logs
  },
}
