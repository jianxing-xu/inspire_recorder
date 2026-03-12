import { getDb } from './db'
import type { AppSettings } from '@inspire-recorder/shared'

let settingsCache: AppSettings = {}

export function loadSettings(): void {
  const db = getDb()
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[]
  settingsCache = {}
  for (const { key, value } of rows) {
    settingsCache[key as keyof AppSettings] = value
  }
}

export function getSetting(key?: keyof AppSettings): AppSettings | string | undefined {
  if (!key) return settingsCache
  return settingsCache[key]
}

export function getAllSettings(): AppSettings {
  return { ...settingsCache }
}

export function setSetting(key: keyof AppSettings, value: string): void {
  const db = getDb()
  db.prepare(`
    INSERT INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `).run(key, value)
  settingsCache[key] = value
}
