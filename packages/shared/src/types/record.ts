export type RecordType = 'text' | 'image' | 'screenshot' | 'url'
export type LLMStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'skipped'
export type SyncStatus = 'pending' | 'synced' | 'failed'
export type EditSource = 'auto' | 'manual'
export type TaskStatus = 'pending' | 'processing' | 'completed' | 'failed'
export type TaskType = 'llm_summarize' | 'sync_upload' | 'sync_download' | 'image_upload'
export type PeriodType = 'daily' | '3day' | 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'yearly'
export type SummaryStatus = 'pending' | 'processing' | 'completed' | 'failed'

export interface Record {
  id: string
  content: string
  type: RecordType
  size_bytes: number
  weight: number
  summary?: string
  tags: string[]
  source_app?: string
  source_url?: string
  image_local_path?: string
  image_remote_url?: string
  created_at: string
  updated_at: string
  edit_source: EditSource
  llm_status: LLMStatus
  sync_status: SyncStatus
  synced_at?: string
  server_id?: string
  is_locked: boolean
  is_deleted: boolean
}

export interface TaskItem {
  id: string
  type: TaskType
  record_id?: string
  status: TaskStatus
  priority: number
  attempts: number
  max_attempts: number
  next_retry_at?: string
  error?: string
  payload: Record<string, unknown>
  created_at: string
  updated_at: string
}

export interface SyncDelta {
  records: Partial<Record>[]
  lastSyncAt: string
}

export interface SyncPullResponse {
  records: Record[]
  syncedAt: string
}

export interface SummaryPeriod {
  id: string
  period_type: PeriodType
  period_start: string
  period_end: string
  content?: string
  brief?: string
  status: SummaryStatus
  created_at: string
}

export interface AppSettings {
  auth_token?: string
  server_url?: string
  llm_provider?: string
  llm_api_key?: string
  llm_base_url?: string
  llm_model?: string
  hotkey?: string
  sync_enabled?: string
  summary_subscriptions?: string
  user_email?: string
}

export interface UserInfo {
  id: string
  email: string
  level: 'free' | 'pro' | 'enterprise'
  llmConfig?: {
    provider: string
    apiKey: string
    baseUrl?: string
    model?: string
  }
  summarySubscriptions: PeriodType[]
}
