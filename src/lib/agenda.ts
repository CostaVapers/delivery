import { db } from './db'
import { madridNow, parseWeek, type Closure } from './schedule'

export type SavedClosure = Closure & { id: number; note: string }

export async function getWeek() {
  const { rows } = await (await db()).query<{ value: string }>("SELECT value FROM settings WHERE key = 'horario'")
  return parseWeek(rows[0]?.value ?? '')
}

/** Cierres de hoy en adelante; los pasados ya no pintan nada. */
export async function listClosures(): Promise<SavedClosure[]> {
  const { rows } = await (await db()).query<{ id: number; from_day: string; to_day: string; start_min: number | null; end_min: number | null; note: string }>(
    `SELECT id, to_char(from_day, 'YYYY-MM-DD') AS from_day, to_char(to_day, 'YYYY-MM-DD') AS to_day, start_min, end_min, note
       FROM closures WHERE to_day >= $1::date ORDER BY from_day, start_min NULLS FIRST, id`,
    [madridNow().iso],
  )
  return rows.map((r) => ({ id: r.id, from: r.from_day, to: r.to_day, start: r.start_min, end: r.end_min, note: r.note }))
}
