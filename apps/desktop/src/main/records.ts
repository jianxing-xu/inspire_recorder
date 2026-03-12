import { nanoid } from 'nanoid'
import { getDb } from './db'
import type { Record, RecordCreateInput, RecordUpdateInput, RecordListOptions, StatsResult } from '@inspire-recorder/shared'

function parseRecord(row: Record<string, unknown>): Record {
  return {
    ...(row as Record),
    tags: JSON.parse((row.tags as string) || '[]'),
    is_locked: Boolean(row.is_locked),
    is_deleted: Boolean(row.is_deleted)
  }
}

function getPeriodFilter(period: string): { start: string; end: string } | null {
  const now = new Date()
  const pad = (n: number): string => String(n).padStart(2, '0')
  const toISO = (d: Date): string =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`

  const startOf = (daysAgo: number): Date => {
    const d = new Date(now)
    d.setDate(d.getDate() - daysAgo)
    d.setHours(0, 0, 0, 0)
    return d
  }

  switch (period) {
    case 'today':
      return { start: toISO(startOf(0)), end: toISO(now) }
    case '3days':
      return { start: toISO(startOf(2)), end: toISO(now) }
    case 'week':
      return { start: toISO(startOf(6)), end: toISO(now) }
    case 'halfmonth':
      return { start: toISO(startOf(14)), end: toISO(now) }
    case 'month':
      return { start: toISO(startOf(29)), end: toISO(now) }
    case 'quarter':
      return { start: toISO(startOf(89)), end: toISO(now) }
    case 'year':
      return { start: toISO(startOf(364)), end: toISO(now) }
    default:
      return null
  }
}

export function createRecord(input: RecordCreateInput): Record {
  const db = getDb()
  const id = nanoid()
  const now = new Date().toISOString().replace('T', ' ').substring(0, 19)

  db.prepare(`
    INSERT INTO records (id, content, type, size_bytes, weight, tags, source_app, source_url, image_local_path, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.content,
    input.type,
    input.size_bytes ?? 0,
    input.weight ?? 5,
    JSON.stringify(input.tags ?? []),
    input.source_app ?? null,
    input.source_url ?? null,
    input.image_local_path ?? null,
    now,
    now
  )

  return getRecord(id)!
}

export function listRecords(options: RecordListOptions = {}): Record[] {
  const db = getDb()
  const { period, keyword, limit = 100, offset = 0 } = options

  if (keyword && keyword.trim()) {
    const sanitized = keyword.trim().replace(/['"*]/g, '') + '*'
    const rows = db.prepare(`
      SELECT r.* FROM records r
      JOIN records_fts fts ON r.id = fts.id
      WHERE records_fts MATCH ?
        AND r.is_deleted = 0
      ORDER BY r.created_at DESC
      LIMIT ? OFFSET ?
    `).all(sanitized, limit, offset)
    return (rows as Record<string, unknown>[]).map(parseRecord)
  }

  const periodFilter = period ? getPeriodFilter(period) : null

  if (periodFilter) {
    const rows = db.prepare(`
      SELECT * FROM records
      WHERE is_deleted = 0
        AND created_at >= ?
        AND created_at <= ?
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `).all(periodFilter.start, periodFilter.end, limit, offset)
    return (rows as Record<string, unknown>[]).map(parseRecord)
  }

  const rows = db.prepare(`
    SELECT * FROM records
    WHERE is_deleted = 0
    ORDER BY created_at DESC
    LIMIT ? OFFSET ?
  `).all(limit, offset)
  return (rows as Record<string, unknown>[]).map(parseRecord)
}

export function getRecord(id: string): Record | null {
  const db = getDb()
  const row = db.prepare('SELECT * FROM records WHERE id = ?').get(id)
  return row ? parseRecord(row as Record<string, unknown>) : null
}

export function updateRecord(input: RecordUpdateInput): Record {
  const db = getDb()
  const { id, ...fields } = input

  const updates: string[] = []
  const values: unknown[] = []

  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined) {
      updates.push(`${key} = ?`)
      let bindValue: string | number | null
      if (key === 'tags') bindValue = JSON.stringify(value)
      else if (typeof value === 'boolean') bindValue = value ? 1 : 0
      else bindValue = value as string | number | null
      values.push(bindValue)
    }
  }

  updates.push('updated_at = ?')
  values.push(new Date().toISOString().replace('T', ' ').substring(0, 19))
  values.push(id)

  db.prepare(`UPDATE records SET ${updates.join(', ')} WHERE id = ?`).run(...values)
  return getRecord(id)!
}

export function deleteRecord(id: string): void {
  const db = getDb()
  db.prepare("UPDATE records SET is_deleted = 1, updated_at = datetime('now') WHERE id = ?").run(id)
}

export function getStats(period?: string): StatsResult {
  const db = getDb()
  const periodFilter = period ? getPeriodFilter(period) : null

  const baseWhere = periodFilter
    ? `WHERE is_deleted = 0 AND created_at >= '${periodFilter.start}' AND created_at <= '${periodFilter.end}'`
    : 'WHERE is_deleted = 0'

  const total = (db.prepare(`SELECT COUNT(*) as count FROM records ${baseWhere}`).get() as { count: number }).count
  const byType = db.prepare(`SELECT type, COUNT(*) as count FROM records ${baseWhere} GROUP BY type`).all() as { type: string; count: number }[]
  const avgWeight = (db.prepare(`SELECT AVG(weight) as avg FROM records ${baseWhere}`).get() as { avg: number | null }).avg ?? 0

  return { total, by_type: byType, avg_weight: Math.round(avgWeight * 10) / 10 }
}
