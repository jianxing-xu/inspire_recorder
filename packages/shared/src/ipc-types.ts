import type { Record, TaskItem, AppSettings, SyncDelta, SyncPullResponse, PeriodType } from './types/record'

export type PeriodFilter = 'today' | '3days' | 'week' | 'halfmonth' | 'month' | 'quarter' | 'year' | 'all'

export interface RecordListOptions {
  period?: PeriodFilter
  keyword?: string
  limit?: number
  offset?: number
}

export interface RecordCreateInput {
  content: string
  type: Record['type']
  size_bytes?: number
  weight?: number
  tags?: string[]
  source_app?: string
  source_url?: string
  image_local_path?: string
}

export interface RecordUpdateInput {
  id: string
  content?: string
  weight?: number
  tags?: string[]
  summary?: string
  edit_source?: Record['edit_source']
  image_remote_url?: string
  llm_status?: Record['llm_status']
  sync_status?: Record['sync_status']
  synced_at?: string
  server_id?: string
  is_locked?: boolean
  is_deleted?: boolean
}

export interface StatsResult {
  total: number
  by_type: { type: string; count: number }[]
  avg_weight: number
}

// 定义所有 IPC API 的类型契约
export interface IpcApi {
  // Records
  'record:create': (input: RecordCreateInput) => Promise<Record>
  'record:list': (options?: RecordListOptions) => Promise<Record[]>
  'record:get': (id: string) => Promise<Record | null>
  'record:update': (input: RecordUpdateInput) => Promise<Record>
  'record:delete': (id: string) => Promise<void>
  'record:stats': (period?: PeriodFilter) => Promise<StatsResult>

  // Tasks
  'task:list': (status?: TaskItem['status']) => Promise<TaskItem[]>

  // Settings
  'settings:get': (key?: keyof AppSettings) => Promise<AppSettings | string | undefined>
  'settings:set': (key: keyof AppSettings, value: string) => Promise<void>
  'settings:get-all': () => Promise<AppSettings>

  // Sync
  'sync:push': (delta: SyncDelta) => Promise<void>
  'sync:pull': () => Promise<SyncPullResponse>
  'sync:trigger': () => Promise<void>
}

// Renderer 端可访问的 window.api 类型
export type WindowApi = {
  [K in keyof IpcApi]: IpcApi[K]
} & {
  onTaskQueueUpdate: (callback: (tasks: TaskItem[]) => void) => () => void
  onSyncStatusUpdate: (callback: (status: { syncing: boolean; lastSyncAt?: string; error?: string }) => void) => () => void
}

export type { Record, TaskItem, AppSettings, SyncDelta, SyncPullResponse, PeriodType }
