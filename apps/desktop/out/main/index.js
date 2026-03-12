"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
const electron = require("electron");
const path = require("path");
const utils = require("@electron-toolkit/utils");
const Database = require("better-sqlite3");
const fs = require("fs");
const nanoid = require("nanoid");
let db = null;
const SCHEMA_VERSION = 1;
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
`;
function getDb() {
  if (!db) {
    throw new Error("Database not initialized. Call initDb() first.");
  }
  return db;
}
function initDb() {
  const userDataPath = electron.app.getPath("userData");
  const dbPath = path.join(userDataPath, "inspire_recorder.sqlite");
  const imagesDir = path.join(userDataPath, "images");
  if (!fs.existsSync(imagesDir)) {
    fs.mkdirSync(imagesDir, { recursive: true });
  }
  db = new Database(dbPath);
  db.exec(INIT_SQL);
  const versionRow = db.prepare("SELECT version FROM schema_version").get();
  if (!versionRow) {
    db.prepare("INSERT INTO schema_version (version) VALUES (?)").run(SCHEMA_VERSION);
  } else if (versionRow.version < SCHEMA_VERSION) {
    runMigrations(db, versionRow.version);
  }
}
function runMigrations(database, fromVersion) {
  console.log(`DB migration from version ${fromVersion} to ${SCHEMA_VERSION}`);
  database.prepare("UPDATE schema_version SET version = ?").run(SCHEMA_VERSION);
}
function closeDb() {
  if (db) {
    db.close();
    db = null;
  }
}
let settingsCache = {};
function loadSettings() {
  const db2 = getDb();
  const rows = db2.prepare("SELECT key, value FROM settings").all();
  settingsCache = {};
  for (const { key, value } of rows) {
    settingsCache[key] = value;
  }
}
function getSetting(key) {
  if (!key) return settingsCache;
  return settingsCache[key];
}
function getAllSettings() {
  return { ...settingsCache };
}
function setSetting(key, value) {
  const db2 = getDb();
  db2.prepare(`
    INSERT INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `).run(key, value);
  settingsCache[key] = value;
}
function parseRecord(row) {
  return {
    ...row,
    tags: JSON.parse(row.tags || "[]"),
    is_locked: Boolean(row.is_locked),
    is_deleted: Boolean(row.is_deleted)
  };
}
function getPeriodFilter(period) {
  const now = /* @__PURE__ */ new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  const startOf = (daysAgo) => {
    const d = new Date(now);
    d.setDate(d.getDate() - daysAgo);
    d.setHours(0, 0, 0, 0);
    return d;
  };
  switch (period) {
    case "today":
      return { start: toISO(startOf(0)), end: toISO(now) };
    case "3days":
      return { start: toISO(startOf(2)), end: toISO(now) };
    case "week":
      return { start: toISO(startOf(6)), end: toISO(now) };
    case "halfmonth":
      return { start: toISO(startOf(14)), end: toISO(now) };
    case "month":
      return { start: toISO(startOf(29)), end: toISO(now) };
    case "quarter":
      return { start: toISO(startOf(89)), end: toISO(now) };
    case "year":
      return { start: toISO(startOf(364)), end: toISO(now) };
    default:
      return null;
  }
}
function createRecord(input) {
  const db2 = getDb();
  const id = nanoid.nanoid();
  const now = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").substring(0, 19);
  db2.prepare(`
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
  );
  return getRecord(id);
}
function listRecords(options = {}) {
  const db2 = getDb();
  const { period, keyword, limit = 100, offset = 0 } = options;
  if (keyword && keyword.trim()) {
    const sanitized = keyword.trim().replace(/['"*]/g, "") + "*";
    const rows2 = db2.prepare(`
      SELECT r.* FROM records r
      JOIN records_fts fts ON r.id = fts.id
      WHERE records_fts MATCH ?
        AND r.is_deleted = 0
      ORDER BY r.created_at DESC
      LIMIT ? OFFSET ?
    `).all(sanitized, limit, offset);
    return rows2.map(parseRecord);
  }
  const periodFilter = period ? getPeriodFilter(period) : null;
  if (periodFilter) {
    const rows2 = db2.prepare(`
      SELECT * FROM records
      WHERE is_deleted = 0
        AND created_at >= ?
        AND created_at <= ?
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `).all(periodFilter.start, periodFilter.end, limit, offset);
    return rows2.map(parseRecord);
  }
  const rows = db2.prepare(`
    SELECT * FROM records
    WHERE is_deleted = 0
    ORDER BY created_at DESC
    LIMIT ? OFFSET ?
  `).all(limit, offset);
  return rows.map(parseRecord);
}
function getRecord(id) {
  const db2 = getDb();
  const row = db2.prepare("SELECT * FROM records WHERE id = ?").get(id);
  return row ? parseRecord(row) : null;
}
function updateRecord(input) {
  const db2 = getDb();
  const { id, ...fields } = input;
  const updates = [];
  const values = [];
  for (const [key, value] of Object.entries(fields)) {
    if (value !== void 0) {
      updates.push(`${key} = ?`);
      let bindValue;
      if (key === "tags") bindValue = JSON.stringify(value);
      else if (typeof value === "boolean") bindValue = value ? 1 : 0;
      else bindValue = value;
      values.push(bindValue);
    }
  }
  updates.push("updated_at = ?");
  values.push((/* @__PURE__ */ new Date()).toISOString().replace("T", " ").substring(0, 19));
  values.push(id);
  db2.prepare(`UPDATE records SET ${updates.join(", ")} WHERE id = ?`).run(...values);
  return getRecord(id);
}
function deleteRecord(id) {
  const db2 = getDb();
  db2.prepare("UPDATE records SET is_deleted = 1, updated_at = datetime('now') WHERE id = ?").run(id);
}
function getStats(period) {
  const db2 = getDb();
  const periodFilter = period ? getPeriodFilter(period) : null;
  const baseWhere = periodFilter ? `WHERE is_deleted = 0 AND created_at >= '${periodFilter.start}' AND created_at <= '${periodFilter.end}'` : "WHERE is_deleted = 0";
  const total = db2.prepare(`SELECT COUNT(*) as count FROM records ${baseWhere}`).get().count;
  const byType = db2.prepare(`SELECT type, COUNT(*) as count FROM records ${baseWhere} GROUP BY type`).all();
  const avgWeight = db2.prepare(`SELECT AVG(weight) as avg FROM records ${baseWhere}`).get().avg ?? 0;
  return { total, by_type: byType, avg_weight: Math.round(avgWeight * 10) / 10 };
}
let workerInterval = null;
let mainWindow$1 = null;
function parseTask(row) {
  return {
    ...row,
    payload: JSON.parse(row.payload || "{}")
  };
}
function setMainWindowRef(win) {
  mainWindow$1 = win;
}
function enqueueTask(type, payload = {}, options = {}) {
  const db2 = getDb();
  const id = nanoid.nanoid();
  const now = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").substring(0, 19);
  db2.prepare(`
    INSERT INTO task_queue (id, type, record_id, status, priority, max_attempts, payload, created_at, updated_at)
    VALUES (?, ?, ?, 'pending', ?, ?, ?, ?, ?)
  `).run(
    id,
    type,
    options.recordId ?? null,
    options.priority ?? 5,
    options.maxAttempts ?? 3,
    JSON.stringify(payload),
    now,
    now
  );
  return id;
}
function listTasks(status) {
  const db2 = getDb();
  const rows = status ? db2.prepare("SELECT * FROM task_queue WHERE status = ? ORDER BY priority ASC, created_at ASC").all(status) : db2.prepare("SELECT * FROM task_queue ORDER BY priority ASC, created_at ASC").all();
  return rows.map(parseTask);
}
function recoverCrashedTasks() {
  const db2 = getDb();
  const affected = db2.prepare(
    "UPDATE task_queue SET status = 'pending', updated_at = datetime('now') WHERE status = 'processing'"
  ).run();
  if (affected.changes > 0) {
    console.log(`[TaskWorker] Recovered ${affected.changes} crashed tasks`);
  }
}
async function executeTask(task) {
  const db2 = getDb();
  db2.prepare(
    "UPDATE task_queue SET status = 'processing', updated_at = datetime('now') WHERE id = ?"
  ).run(task.id);
  try {
    switch (task.type) {
      case "llm_summarize":
        await handleLLMSummarize(task);
        break;
      case "sync_upload":
        await handleSyncUpload(task);
        break;
      case "image_upload":
        await handleImageUpload(task);
        break;
      default:
        throw new Error(`Unknown task type: ${task.type}`);
    }
    db2.prepare(
      "UPDATE task_queue SET status = 'completed', updated_at = datetime('now') WHERE id = ?"
    ).run(task.id);
  } catch (err) {
    const attempts = task.attempts + 1;
    const maxAttempts = task.max_attempts;
    if (attempts >= maxAttempts) {
      db2.prepare(
        "UPDATE task_queue SET status = 'failed', attempts = ?, error = ?, updated_at = datetime('now') WHERE id = ?"
      ).run(attempts, String(err), task.id);
      if (task.record_id) {
        updateRecord({ id: task.record_id, llm_status: "failed", is_locked: false });
      }
    } else {
      const delayMs = Math.min(1e3 * Math.pow(2, attempts), 6e4);
      const nextRetry = new Date(Date.now() + delayMs).toISOString().replace("T", " ").substring(0, 19);
      db2.prepare(
        "UPDATE task_queue SET status = 'pending', attempts = ?, next_retry_at = ?, error = ?, updated_at = datetime('now') WHERE id = ?"
      ).run(attempts, nextRetry, String(err), task.id);
    }
  }
  notifyRenderer();
}
async function handleLLMSummarize(task) {
  const recordId = task.record_id;
  if (!recordId) throw new Error("No record_id for llm_summarize task");
  const record = getRecord(recordId);
  if (!record) throw new Error(`Record ${recordId} not found`);
  updateRecord({ id: recordId, llm_status: "processing", is_locked: true });
  notifyRenderer();
  const serverUrl = getSetting("server_url");
  const authToken = getSetting("auth_token");
  let summary = null;
  if (serverUrl && authToken) {
    try {
      const res = await fetch(`${serverUrl}/api/llm/summarize`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({ recordId, content: record.content, type: record.type }),
        signal: AbortSignal.timeout(3e4)
      });
      if (res.ok) {
        const data = await res.json();
        summary = data.summary;
      }
    } catch {
      console.log("[TaskWorker] Backend LLM unavailable, falling back to local key");
    }
  }
  if (!summary) {
    const localApiKey = getSetting("llm_api_key");
    const provider = getSetting("llm_provider") ?? "anthropic";
    const baseUrl = getSetting("llm_base_url");
    const model = getSetting("llm_model") ?? "claude-3-5-haiku-20241022";
    if (!localApiKey) {
      throw new Error("No LLM API key configured");
    }
    const prompt = `你是一个思维扩展助手。用户记录了以下内容：

${record.content}

请分析用户的真实意图，用200字给出深刻的总结——不仅说明用户记录了什么，更要分析他/她为什么记录这个，可能想解决什么问题，以及你认为用户没有意识到的潜在关联或延伸思考方向。`;
    if (provider === "openai" || baseUrl) {
      const apiUrl = baseUrl ? `${baseUrl}/chat/completions` : "https://api.openai.com/v1/chat/completions";
      const res = await fetch(apiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localApiKey}`
        },
        body: JSON.stringify({
          model: model ?? "gpt-4o-mini",
          messages: [{ role: "user", content: prompt }],
          max_tokens: 500
        }),
        signal: AbortSignal.timeout(6e4)
      });
      const data = await res.json();
      summary = data.choices[0]?.message?.content ?? "";
    } else {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": localApiKey,
          "anthropic-version": "2023-06-01"
        },
        body: JSON.stringify({
          model,
          max_tokens: 500,
          messages: [{ role: "user", content: prompt }]
        }),
        signal: AbortSignal.timeout(6e4)
      });
      const data = await res.json();
      summary = data.content[0]?.text ?? "";
    }
  }
  updateRecord({
    id: recordId,
    summary,
    llm_status: "completed",
    is_locked: false,
    edit_source: "auto"
  });
  enqueueTask("sync_upload", { recordId }, { recordId, priority: 6 });
}
async function handleSyncUpload(task) {
  const serverUrl = getSetting("server_url");
  const authToken = getSetting("auth_token");
  const syncEnabled = getSetting("sync_enabled");
  if (!serverUrl || !authToken || syncEnabled === "false") return;
  const recordId = task.record_id ?? task.payload.recordId;
  if (!recordId) return;
  const record = getRecord(recordId);
  if (!record) return;
  const res = await fetch(`${serverUrl}/api/sync/push`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${authToken}`
    },
    body: JSON.stringify({
      records: [record],
      lastSyncAt: record.synced_at ?? (/* @__PURE__ */ new Date(0)).toISOString()
    }),
    signal: AbortSignal.timeout(3e4)
  });
  if (res.ok) {
    const data = await res.json();
    updateRecord({ id: recordId, sync_status: "synced", synced_at: data.syncedAt });
  } else {
    throw new Error(`Sync failed: ${res.status}`);
  }
}
async function handleImageUpload(task) {
  const serverUrl = getSetting("server_url");
  const authToken = getSetting("auth_token");
  if (!serverUrl || !authToken) return;
  const { recordId, localPath } = task.payload;
  const fs2 = await import("fs");
  const imageBuffer = fs2.readFileSync(localPath);
  const formData = new FormData();
  formData.append("image", new Blob([imageBuffer]), "image.png");
  const res = await fetch(`${serverUrl}/api/upload/image`, {
    method: "POST",
    headers: { Authorization: `Bearer ${authToken}` },
    body: formData,
    signal: AbortSignal.timeout(6e4)
  });
  if (res.ok) {
    const data = await res.json();
    updateRecord({ id: recordId, image_remote_url: data.imageRemoteUrl });
    enqueueTask("llm_summarize", {}, { recordId, priority: 5 });
  } else {
    throw new Error(`Image upload failed: ${res.status}`);
  }
}
function notifyRenderer() {
  if (mainWindow$1 && !mainWindow$1.isDestroyed()) {
    const tasks = listTasks();
    mainWindow$1.webContents.send("task-queue-update", tasks);
  }
}
async function tick() {
  const db2 = getDb();
  const now = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").substring(0, 19);
  const task = db2.prepare(`
    SELECT * FROM task_queue
    WHERE status = 'pending'
      AND (next_retry_at IS NULL OR next_retry_at <= ?)
    ORDER BY priority ASC, created_at ASC
    LIMIT 1
  `).get(now);
  if (task) {
    await executeTask(parseTask(task));
  }
}
function startTaskWorker() {
  recoverCrashedTasks();
  workerInterval = setInterval(() => {
    tick().catch(console.error);
  }, 3e3);
  console.log("[TaskWorker] Started");
}
function stopTaskWorker() {
  if (workerInterval) {
    clearInterval(workerInterval);
    workerInterval = null;
  }
}
const DRAG_DISTANCE_THRESHOLD = 10;
const DRAG_TIME_THRESHOLD_MS = 100;
const DOUBLE_CLICK_INTERVAL_MS = 500;
const DOUBLE_CLICK_DISTANCE = 5;
const COOLDOWN_MS = 300;
let hookActive = false;
let pendingText = "";
let uioHook = null;
let getSelectedTextFn = null;
let dragStart = null;
let lastClickTime = 0;
let lastClickX = 0;
let lastClickY = 0;
let lastTriggerTime = 0;
const HOOK_STOP_DELAY_MS = 50;
const HOOK_RESTART_DELAY_MS = 80;
function delay(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
async function readSelectedTextAsync() {
  if (!getSelectedTextFn) return "";
  if (uioHook) {
    try {
      uioHook.uIOhook.stop();
    } catch {
    }
    await delay(HOOK_STOP_DELAY_MS);
  }
  try {
    const text = getSelectedTextFn();
    await delay(HOOK_RESTART_DELAY_MS);
    return text;
  } catch {
    return "";
  } finally {
    if (uioHook && hookActive) {
      try {
        uioHook.uIOhook.start();
      } catch {
      }
    }
  }
}
function isOwnWindowFocused() {
  return electron.BrowserWindow.getAllWindows().some(
    (win) => !win.isDestroyed() && win.isFocused()
  );
}
function startMouseHook(onTextSelected, onDismiss, getOverlayBounds) {
  try {
    uioHook = require("uiohook-napi");
  } catch (err) {
    throw new Error(`uiohook-napi not available: ${err}`);
  }
  try {
    const mod = require("node-get-selected-text");
    getSelectedTextFn = mod.getSelectedText;
  } catch (err) {
    console.warn("[MouseHook] node-get-selected-text not available:", err);
  }
  hookActive = true;
  uioHook.uIOhook.on("mousedown", (event) => {
    if (!hookActive) return;
    if (event.button !== 1) return;
    dragStart = { x: event.x, y: event.y, time: Date.now() };
  });
  uioHook.uIOhook.on("mouseup", (event) => {
    if (!hookActive) return;
    if (event.button !== 1 || !dragStart) return;
    const physX = event.x;
    const physY = event.y;
    const dx = Math.abs(physX - dragStart.x);
    const dy = Math.abs(physY - dragStart.y);
    const distance = Math.sqrt(dx * dx + dy * dy);
    const elapsed = Date.now() - dragStart.time;
    dragStart = null;
    const isDrag = distance >= DRAG_DISTANCE_THRESHOLD && elapsed >= DRAG_TIME_THRESHOLD_MS;
    const clickDist = Math.sqrt(
      (physX - lastClickX) ** 2 + (physY - lastClickY) ** 2
    );
    const clickInterval = Date.now() - lastClickTime;
    const isDoubleClick = clickInterval < DOUBLE_CLICK_INTERVAL_MS && clickDist < DOUBLE_CLICK_DISTANCE;
    lastClickTime = Date.now();
    lastClickX = physX;
    lastClickY = physY;
    if (!isDrag && !isDoubleClick) {
      setTimeout(onDismiss, 100);
      return;
    }
    const now = Date.now();
    if (now - lastTriggerTime < COOLDOWN_MS) return;
    lastTriggerTime = now;
    const cursorPt = electron.screen.getCursorScreenPoint();
    if (isOwnWindowFocused()) return;
    const selectDelay = isDoubleClick ? 120 : 80;
    setTimeout(async () => {
      const text = await readSelectedTextAsync();
      const kind = isDoubleClick ? "double-click" : "drag";
      console.log(`[MouseHook] ${kind} select, len=${text.length}, hex=${Buffer.from(text).toString("hex").slice(0, 40)}`);
      if (text && text.trim().length > 0) {
        pendingText = text.trim();
        onTextSelected(cursorPt.x, cursorPt.y, pendingText);
      }
    }, selectDelay);
  });
  uioHook.uIOhook.start();
  console.log("[MouseHook] Started");
}
function stopMouseHook() {
  hookActive = false;
  if (uioHook) {
    try {
      uioHook.uIOhook.stop();
    } catch {
    }
  }
}
function getPendingText() {
  return pendingText;
}
function clearPendingText() {
  pendingText = "";
}
let mainWindow = null;
let overlayWindow = null;
let tray = null;
function createMainWindow() {
  mainWindow = new electron.BrowserWindow({
    width: 500,
    height: 600,
    minWidth: 500,
    minHeight: 300,
    show: false,
    frame: true,
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "default",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.js"),
      sandbox: false,
      contextIsolation: true
    }
  });
  setMainWindowRef(mainWindow);
  mainWindow.on("ready-to-show", () => {
    mainWindow.show();
  });
  mainWindow.on("close", (event) => {
    event.preventDefault();
    mainWindow.hide();
  });
  mainWindow.webContents.setWindowOpenHandler((details) => {
    electron.shell.openExternal(details.url);
    return { action: "deny" };
  });
  if (utils.is.dev && process.env["ELECTRON_RENDERER_URL"]) {
    mainWindow.loadURL(process.env["ELECTRON_RENDERER_URL"]);
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, "../renderer/index.html"));
  }
}
function createTray() {
  const iconPath = path.join(__dirname, "../../resources/tray-icon.png");
  const icon = electron.nativeImage.createFromPath(iconPath);
  if (icon.isEmpty()) {
    const emptyIcon = electron.nativeImage.createEmpty();
    tray = new electron.Tray(emptyIcon);
  } else {
    tray = new electron.Tray(icon.resize({ width: 16, height: 16 }));
  }
  tray.setToolTip("Inspire Recorder");
  const contextMenu = electron.Menu.buildFromTemplate([
    { label: "打开 Inspire Recorder", click: showMainWindow },
    { type: "separator" },
    { label: "退出", click: () => {
      electron.app.exit(0);
    } }
  ]);
  tray.setContextMenu(contextMenu);
  tray.on("click", () => {
    if (mainWindow?.isVisible()) {
      mainWindow.focus();
    } else {
      showMainWindow();
    }
  });
  tray.on("double-click", showMainWindow);
}
function showMainWindow() {
  if (!mainWindow) {
    createMainWindow();
  } else if (mainWindow.isMinimized()) {
    mainWindow.restore();
  } else if (!mainWindow.isVisible()) {
    mainWindow.show();
  }
  mainWindow.focus();
}
function initOverlayWindow() {
  overlayWindow = new electron.BrowserWindow({
    width: 100,
    height: 36,
    x: -9999,
    y: -9999,
    show: false,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    skipTaskbar: true,
    focusable: false,
    hasShadow: false,
    backgroundColor: "#00000000",
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.js"),
      sandbox: false,
      contextIsolation: true
    }
  });
  if (utils.is.dev && process.env["ELECTRON_RENDERER_URL"]) {
    overlayWindow.loadURL(`${process.env["ELECTRON_RENDERER_URL"]}#/overlay`);
  } else {
    overlayWindow.loadFile(path.join(__dirname, "../renderer/index.html"), { hash: "/overlay" });
  }
  overlayWindow.on("closed", () => {
    overlayWindow = null;
  });
}
function showOverlayAt(x, y) {
  if (!overlayWindow || overlayWindow.isDestroyed()) {
    initOverlayWindow();
  }
  const wasVisible = overlayWindow.isVisible();
  overlayWindow.setBounds({ x: Math.round(x), y: Math.round(y + 10), width: 100, height: 36 });
  overlayWindow.showInactive();
  if (!wasVisible) {
    overlayWindow.webContents.send("overlay:animate-in");
  }
}
function hideOverlayWindow() {
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.hide();
    overlayWindow.setBounds({ x: -9999, y: -9999, width: 100, height: 36 });
  }
}
function closeOverlayWindow() {
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.close();
    overlayWindow = null;
  }
}
function setupIpcHandlers() {
  electron.ipcMain.handle("record:create", (_, input) => createRecord(input));
  electron.ipcMain.handle("record:list", (_, options) => listRecords(options));
  electron.ipcMain.handle("record:get", (_, id) => getRecord(id));
  electron.ipcMain.handle("record:update", (_, input) => updateRecord(input));
  electron.ipcMain.handle("record:delete", (_, id) => deleteRecord(id));
  electron.ipcMain.handle("record:stats", (_, period) => getStats(period));
  electron.ipcMain.handle("task:list", (_, status) => listTasks(status));
  electron.ipcMain.handle("settings:get", (_, key) => getSetting(key));
  electron.ipcMain.handle("settings:set", (_, key, value) => setSetting(key, value));
  electron.ipcMain.handle("settings:get-all", () => getAllSettings());
  electron.ipcMain.handle("sync:trigger", async () => {
    enqueueTask("sync_upload", {}, { priority: 3 });
  });
  electron.ipcMain.handle("overlay:record", async (_, { sourceApp }) => {
    hideOverlayWindow();
    const text = getPendingText();
    clearPendingText();
    if (!text) return null;
    const record = createRecord({
      content: text,
      type: "text",
      size_bytes: Buffer.byteLength(text, "utf8"),
      source_app: sourceApp
    });
    enqueueTask("llm_summarize", {}, { recordId: record.id, priority: 5 });
    return record;
  });
  electron.ipcMain.handle("overlay:dismiss", () => {
    hideOverlayWindow();
  });
  electron.ipcMain.handle("clipboard:capture-image", async () => {
    const image = electron.clipboard.readImage();
    if (!image.isEmpty()) {
      const { app: electronApp2 } = await import("electron");
      const path2 = await import("path");
      const fs2 = await import("fs");
      const { nanoid: nanoid2 } = await import("nanoid");
      const imagesDir = path2.join(electronApp2.getPath("userData"), "images");
      const filename = `${nanoid2()}.png`;
      const localPath = path2.join(imagesDir, filename);
      fs2.writeFileSync(localPath, image.toPNG());
      const record = createRecord({
        content: "[图片]",
        type: "image",
        size_bytes: image.toPNG().byteLength,
        image_local_path: localPath
      });
      enqueueTask("image_upload", { recordId: record.id, localPath }, { recordId: record.id, priority: 4 });
      return record;
    }
    return null;
  });
}
function registerHotkeyFallback() {
  const hotkey = getSetting("hotkey") ?? "CmdOrCtrl+Shift+R";
  electron.globalShortcut.register(hotkey, () => {
    const text = electron.clipboard.readText();
    if (text.trim()) {
      const record = createRecord({
        content: text,
        type: "text",
        size_bytes: Buffer.byteLength(text, "utf8"),
        source_app: "hotkey"
      });
      enqueueTask("llm_summarize", {}, { recordId: record.id, priority: 5 });
      showMainWindow();
    }
  });
}
electron.app.whenReady().then(() => {
  utils.electronApp.setAppUserModelId("com.inspire-recorder");
  electron.app.on("browser-window-created", (_, window) => {
    utils.optimizer.watchWindowShortcuts(window);
  });
  initDb();
  loadSettings();
  setupIpcHandlers();
  createMainWindow();
  createTray();
  startTaskWorker();
  initOverlayWindow();
  try {
    const getOverlayBounds = () => {
      if (!overlayWindow || overlayWindow.isDestroyed() || !overlayWindow.isVisible()) return null;
      return overlayWindow.getBounds();
    };
    startMouseHook(showOverlayAt, hideOverlayWindow, getOverlayBounds);
  } catch (err) {
    console.warn("[Main] Mouse hook unavailable, using hotkey fallback:", err);
    registerHotkeyFallback();
  }
  electron.app.on("activate", () => {
    showMainWindow();
  });
});
electron.app.on("window-all-closed", () => {
});
electron.app.on("before-quit", () => {
  stopTaskWorker();
  stopMouseHook();
  electron.globalShortcut.unregisterAll();
  closeDb();
});
exports.closeOverlayWindow = closeOverlayWindow;
exports.hideOverlayWindow = hideOverlayWindow;
exports.showOverlayAt = showOverlayAt;
