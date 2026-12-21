import { db } from './db'

export async function getSetting(key: string) {
  const { rows } = await (await db()).query<{ value: string }>('SELECT value FROM settings WHERE key = $1', [key])
  return rows[0]?.value ?? ''
}

export async function setSetting(key: string, value: string) {
  await (await db()).query('INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = excluded.value', [key, value])
}
