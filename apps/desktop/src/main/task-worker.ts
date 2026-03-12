import { nanoid } from 'nanoid'
import { getDb } from './db'
import { updateRecord, getRecord } from './records'
import { getSetting } from './settings'
import type { TaskItem, TaskType } from '@inspire-recorder/shared'
import type { BrowserWindow } from 'electron'

let workerInterval: NodeJS.Timeout | null = null
let mainWindow: BrowserWindow | null = null

function parseTask(row: Record<string, unknown>): TaskItem {
  return {
    ...(row as TaskItem),
    payload: JSON.parse((row.payload as string) || '{}')
  }
}

export function setMainWindowRef(win: BrowserWindow): void {
  mainWindow = win
}

export function enqueueTask(
  type: TaskType,
  payload: Record<string, unknown> = {},
  options: { recordId?: string; priority?: number; maxAttempts?: number } = {}
): string {
  const db = getDb()
  const id = nanoid()
  const now = new Date().toISOString().replace('T', ' ').substring(0, 19)

  db.prepare(`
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
  )

  return id
}

export function listTasks(status?: string): TaskItem[] {
  const db = getDb()
  const rows = status
    ? db.prepare('SELECT * FROM task_queue WHERE status = ? ORDER BY priority ASC, created_at ASC').all(status)
    : db.prepare('SELECT * FROM task_queue ORDER BY priority ASC, created_at ASC').all()
  return (rows as Record<string, unknown>[]).map(parseTask)
}

function recoverCrashedTasks(): void {
  const db = getDb()
  const affected = db.prepare(
    "UPDATE task_queue SET status = 'pending', updated_at = datetime('now') WHERE status = 'processing'"
  ).run()
  if (affected.changes > 0) {
    console.log(`[TaskWorker] Recovered ${affected.changes} crashed tasks`)
  }
}

async function executeTask(task: TaskItem): Promise<void> {
  const db = getDb()

  db.prepare(
    "UPDATE task_queue SET status = 'processing', updated_at = datetime('now') WHERE id = ?"
  ).run(task.id)

  try {
    switch (task.type) {
      case 'llm_summarize':
        await handleLLMSummarize(task)
        break
      case 'sync_upload':
        await handleSyncUpload(task)
        break
      case 'image_upload':
        await handleImageUpload(task)
        break
      default:
        throw new Error(`Unknown task type: ${task.type}`)
    }

    db.prepare(
      "UPDATE task_queue SET status = 'completed', updated_at = datetime('now') WHERE id = ?"
    ).run(task.id)
  } catch (err) {
    const attempts = task.attempts + 1
    const maxAttempts = task.max_attempts

    if (attempts >= maxAttempts) {
      db.prepare(
        "UPDATE task_queue SET status = 'failed', attempts = ?, error = ?, updated_at = datetime('now') WHERE id = ?"
      ).run(attempts, String(err), task.id)

      if (task.record_id) {
        updateRecord({ id: task.record_id, llm_status: 'failed', is_locked: false })
      }
    } else {
      const delayMs = Math.min(1000 * Math.pow(2, attempts), 60000)
      const nextRetry = new Date(Date.now() + delayMs).toISOString().replace('T', ' ').substring(0, 19)

      db.prepare(
        "UPDATE task_queue SET status = 'pending', attempts = ?, next_retry_at = ?, error = ?, updated_at = datetime('now') WHERE id = ?"
      ).run(attempts, nextRetry, String(err), task.id)
    }
  }

  notifyRenderer()
}

async function handleLLMSummarize(task: TaskItem): Promise<void> {
  const recordId = task.record_id
  if (!recordId) throw new Error('No record_id for llm_summarize task')

  const record = getRecord(recordId)
  if (!record) throw new Error(`Record ${recordId} not found`)

  updateRecord({ id: recordId, llm_status: 'processing', is_locked: true })
  notifyRenderer()

  const serverUrl = getSetting('server_url') as string | undefined
  const authToken = getSetting('auth_token') as string | undefined
  let summary: string | null = null

  // Try backend first
  if (serverUrl && authToken) {
    try {
      const res = await fetch(`${serverUrl}/api/llm/summarize`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({ recordId, content: record.content, type: record.type }),
        signal: AbortSignal.timeout(30000)
      })
      if (res.ok) {
        const data = (await res.json()) as { summary: string }
        summary = data.summary
      }
    } catch {
      console.log('[TaskWorker] Backend LLM unavailable, falling back to local key')
    }
  }

  // Fallback: local API key
  if (!summary) {
    const localApiKey = getSetting('llm_api_key') as string | undefined
    const provider = (getSetting('llm_provider') as string | undefined) ?? 'anthropic'
    const baseUrl = getSetting('llm_base_url') as string | undefined
    const model = (getSetting('llm_model') as string | undefined) ?? 'claude-3-5-haiku-20241022'

    if (!localApiKey) {
      throw new Error('No LLM API key configured')
    }

    const prompt = `你是一个思维扩展助手。用户记录了以下内容：\n\n${record.content}\n\n请分析用户的真实意图，用200字给出深刻的总结——不仅说明用户记录了什么，更要分析他/她为什么记录这个，可能想解决什么问题，以及你认为用户没有意识到的潜在关联或延伸思考方向。`

    if (provider === 'openai' || baseUrl) {
      const apiUrl = baseUrl ? `${baseUrl}/chat/completions` : 'https://api.openai.com/v1/chat/completions'
      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localApiKey}`
        },
        body: JSON.stringify({
          model: model ?? 'gpt-4o-mini',
          messages: [{ role: 'user', content: prompt }],
          max_tokens: 500
        }),
        signal: AbortSignal.timeout(60000)
      })
      const data = (await res.json()) as { choices: { message: { content: string } }[] }
      summary = data.choices[0]?.message?.content ?? ''
    } else {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': localApiKey,
          'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
          model,
          max_tokens: 500,
          messages: [{ role: 'user', content: prompt }]
        }),
        signal: AbortSignal.timeout(60000)
      })
      const data = (await res.json()) as { content: { type: string; text: string }[] }
      summary = data.content[0]?.text ?? ''
    }
  }

  updateRecord({
    id: recordId,
    summary,
    llm_status: 'completed',
    is_locked: false,
    edit_source: 'auto'
  })

  // Queue sync after LLM completes
  enqueueTask('sync_upload', { recordId }, { recordId, priority: 6 })
}

async function handleSyncUpload(task: TaskItem): Promise<void> {
  const serverUrl = getSetting('server_url') as string | undefined
  const authToken = getSetting('auth_token') as string | undefined
  const syncEnabled = getSetting('sync_enabled') as string | undefined

  if (!serverUrl || !authToken || syncEnabled === 'false') return

  const recordId = task.record_id ?? (task.payload as { recordId?: string }).recordId
  if (!recordId) return

  const record = getRecord(recordId)
  if (!record) return

  const res = await fetch(`${serverUrl}/api/sync/push`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`
    },
    body: JSON.stringify({
      records: [record],
      lastSyncAt: record.synced_at ?? new Date(0).toISOString()
    }),
    signal: AbortSignal.timeout(30000)
  })

  if (res.ok) {
    const data = (await res.json()) as { syncedAt: string }
    updateRecord({ id: recordId, sync_status: 'synced', synced_at: data.syncedAt })
  } else {
    throw new Error(`Sync failed: ${res.status}`)
  }
}

async function handleImageUpload(task: TaskItem): Promise<void> {
  const serverUrl = getSetting('server_url') as string | undefined
  const authToken = getSetting('auth_token') as string | undefined
  if (!serverUrl || !authToken) return

  const { recordId, localPath } = task.payload as { recordId: string; localPath: string }
  const fs = await import('fs')
  const imageBuffer = fs.readFileSync(localPath)

  const formData = new FormData()
  formData.append('image', new Blob([imageBuffer]), 'image.png')

  const res = await fetch(`${serverUrl}/api/upload/image`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${authToken}` },
    body: formData,
    signal: AbortSignal.timeout(60000)
  })

  if (res.ok) {
    const data = (await res.json()) as { imageRemoteUrl: string }
    updateRecord({ id: recordId, image_remote_url: data.imageRemoteUrl })
    enqueueTask('llm_summarize', {}, { recordId, priority: 5 })
  } else {
    throw new Error(`Image upload failed: ${res.status}`)
  }
}

function notifyRenderer(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    const tasks = listTasks()
    mainWindow.webContents.send('task-queue-update', tasks)
  }
}

async function tick(): Promise<void> {
  const db = getDb()
  const now = new Date().toISOString().replace('T', ' ').substring(0, 19)

  const task = db.prepare(`
    SELECT * FROM task_queue
    WHERE status = 'pending'
      AND (next_retry_at IS NULL OR next_retry_at <= ?)
    ORDER BY priority ASC, created_at ASC
    LIMIT 1
  `).get(now)

  if (task) {
    await executeTask(parseTask(task as Record<string, unknown>))
  }
}

export function startTaskWorker(): void {
  recoverCrashedTasks()
  workerInterval = setInterval(() => {
    tick().catch(console.error)
  }, 3000)
  console.log('[TaskWorker] Started')
}

export function stopTaskWorker(): void {
  if (workerInterval) {
    clearInterval(workerInterval)
    workerInterval = null
  }
}
