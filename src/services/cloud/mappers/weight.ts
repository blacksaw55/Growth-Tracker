/** Weight ⇄ public.weight_history. */
import type { WeightState } from '@/types/weight'
import { date, num, ordered, rec, str, ts, type StoreMapper } from '../rows'

export const weightMapper: StoreMapper<WeightState> = {
  tables: ['weight_history'],
  encode: (state) =>
    state.entries.map((e, i) =>
      rec(
        'weight_history',
        e.id,
        { measured_on: e.date, weight_kg: e.weightKg, notes: e.note, created_at: e.createdAt, client_updated_at: e.updatedAt },
        i,
      ),
    ),
  decode: (rows) => ({
    entries: ordered(rows.weight_history).map((r) => ({
      id: str(r.client_id),
      date: date(r.measured_on),
      weightKg: num(r.weight_kg),
      note: str(r.notes),
      createdAt: ts(r.created_at),
      updatedAt: ts(r.client_updated_at ?? r.created_at),
    })),
  }),
}
