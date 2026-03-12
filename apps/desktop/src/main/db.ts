import Database from 'better-sqlite3'
import { app } from 'electron'
import path from 'path'
import fs from 'fs'

let db: Database.Database | null = null

const SCHEMA_VERSION = 1

const INIT_SQL = `
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;

CREATE TABLE IF NOT EXISTS schema_version (
  version INTEGER PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS records (
  id TEXT PRIMARY KEY,
  content TEXT NOT NULL,
  type TEXT NOT NULL,
  size_bytes INTEGER DEFAULT 0,
  weight INTEGER DEFAULT 5,
  summary TEXT,
  tags TEXT DEFAULT '[]',
  source_app TEXT,
  source_url TEXT,
  image_local_path TEXT,
  image_remote_url TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  edit_source TEXT DEFAULT 'auto',
  llm_status TEXT DEFAULT 'pending',
  sync_status TEXT DEFAULT 'pending',
  synced_at DATETIME,
  server_id TEXT,
  is_locked INTEGER DEFAULT 0,
  is_deleted INTEGER DEFAULT 0
);

CREATE VIRTUAL TABLE IF NOT EXISTS records_fts USING fts5(
  id UNINDEXED,
  content,
  summary,
  content='records',
  content_rowid='rowid'
);

CREATE TRIGGER IF NOT EXISTS records_ai AFTER INSERT ON records BEGIN
  INSERT INTO records_fts(rowid, id, content, summary) VALUES (new.rowid, new.id, new.content, new.summary);
END;

CREATE TRIGGER IF NOT EXISTS records_au AFTER UPDATE ON records BEGIN
  INSERT INTO records_fts(records_fts, rowid, id, content, summary) VALUES('delete', old.rowid, old.id, old.content, old.summary);
  INSERT INTO records_fts(rowid, id, content, summary) VALUES (new.rowid, new.id, new.content, new.summary);
END;

CREATE TRIGGER IF NOT EXISTS records_ad AFTER DELETE ON records BEGIN
  INSERT INTO records_fts(records_fts, rowid, id, content, summary) VALUES('delete', old.rowid, old.id, old.content, old.summary);
END;

CREATE TABLE IF NOT EXISTS task_queue (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  record_id TEXT,
  status TEXT DEFAULT 'pending',
  priority INTEGER DEFAULT 5,
  attempts INTEGER DEFAULT 0,
  max_attempts INTEGER DEFAULT 3,
  next_retry_at DATETIME,
  error TEXT,
  payload TEXT DEFAULT '{}',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS local_summaries (
  id TEXT PRIMARY KEY,
  period_type TEXT NOT NULL,
  period_start DATETIME NOT NULL,
  period_end DATETIME NOT NULL,
  content TEXT,
  brief TEXT,
  status TEXT DEFAULT 'pending',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
`

export function getDb(): Database.Database {
  if (!db) {
    throw new Error('Database not initialized. Call initDb() first.')
  }
  return db
}

export function initDb(): void {
  const userDataPath = app.getPath('userData')
  const dbPath = path.join(userDataPath, 'inspire_recorder.sqlite')
  const imagesDir = path.join(userDataPath, 'images')

  if (!fs.existsSync(imagesDir)) {
    fs.mkdirSync(imagesDir, { recursive: true })
  }

  db = new Database(dbPath)
  db.exec(INIT_SQL)

  const versionRow = db.prepare('SELECT version FROM schema_version').get() as
    | { version: number }
    | undefined

  if (!versionRow) {
    db.prepare('INSERT INTO schema_version (version) VALUES (?)').run(SCHEMA_VERSION)
  } else if (versionRow.version < SCHEMA_VERSION) {
    runMigrations(db, versionRow.version)
  }
}

function runMigrations(database: Database.Database, fromVersion: number): void {
  // Future migrations go here
  console.log(`DB migration from version ${fromVersion} to ${SCHEMA_VERSION}`)
  database.prepare('UPDATE schema_version SET version = ?').run(SCHEMA_VERSION)
}

export function closeDb(): void {
  if (db) {
    db.close()
    db = null
  }
}
