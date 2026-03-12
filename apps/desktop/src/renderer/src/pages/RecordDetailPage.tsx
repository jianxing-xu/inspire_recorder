import { useState, useEffect } from 'react'
import { useRecordsStore } from '../stores/records-store'
import type { Record } from '@inspire-recorder/shared'
import dayjs from 'dayjs'

interface Props {
  recordId: string
  onBack: () => void
}

export function RecordDetailPage({ recordId, onBack }: Props): JSX.Element {
  const { updateRecord, deleteRecord } = useRecordsStore()
  const [record, setRecord] = useState<Record | null>(null)
  const [content, setContent] = useState('')
  const [weight, setWeight] = useState(5)
  const [tagsInput, setTagsInput] = useState('')
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    window.api['record:get'](recordId).then((r) => {
      if (r) {
        setRecord(r)
        setContent(r.content)
        setWeight(r.weight)
        const tags = Array.isArray(r.tags) ? r.tags : JSON.parse(String(r.tags) || '[]')
        setTagsInput(tags.join(', '))
      }
      setLoading(false)
    })
  }, [recordId])

  useEffect(() => {
    const unsub = window.api.onTaskQueueUpdate(async () => {
      const updated = await window.api['record:get'](recordId)
      if (updated) setRecord(updated)
    })
    return unsub
  }, [recordId])

  const handleSave = async (): Promise<void> => {
    if (!record) return
    setSaving(true)
    try {
      const tags = tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)

      await updateRecord({
        id: record.id,
        content,
        weight,
        tags,
        edit_source: 'manual'
      })
      onBack()
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (): Promise<void> => {
    if (!record || !confirm('确认删除这条记录？')) return
    await deleteRecord(record.id)
    onBack()
  }

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-indigo-300 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!record) {
    return (
      <div className="flex-1 flex items-center justify-center text-gray-400">
        <p>记录不存在</p>
      </div>
    )
  }

  const isLocked = record.is_locked

  return (
    <div className="flex flex-col h-screen bg-white">
      {/* Header */}
      <header className="flex items-center gap-3 px-4 py-3 border-b border-gray-100">
        <button
          onClick={onBack}
          className="text-sm text-indigo-500 hover:text-indigo-700 flex items-center gap-1"
        >
          ← 返回
        </button>
        <div className="flex-1" />
        <span className="text-xs text-gray-400">{dayjs(record.created_at).format('YYYY-MM-DD HH:mm')}</span>
        {record.source_app && (
          <span className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">{record.source_app}</span>
        )}
        <button
          onClick={handleDelete}
          className="text-xs text-red-400 hover:text-red-600"
        >
          删除
        </button>
      </header>

      {/* Content with Lock Overlay */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4 relative">
        {isLocked && (
          <div className="absolute inset-0 bg-white/80 backdrop-blur-sm z-10 flex items-center justify-center">
            <div className="flex flex-col items-center gap-3 text-indigo-500">
              <div className="w-8 h-8 border-3 border-indigo-400 border-t-transparent rounded-full animate-spin" />
              <p className="text-sm font-medium">AI 分析中…</p>
              <p className="text-xs text-gray-400">请稍候，正在生成智能总结</p>
            </div>
          </div>
        )}

        {/* Content */}
        <div>
          <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">内容</label>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            disabled={isLocked}
            rows={6}
            className="w-full text-sm text-gray-800 border border-gray-200 rounded-lg p-3 resize-none focus:outline-none focus:ring-2 focus:ring-indigo-300 disabled:bg-gray-50 disabled:text-gray-400"
          />
        </div>

        {/* LLM Summary */}
        {(record.summary || record.llm_status === 'processing') && (
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
              AI 分析
            </label>
            {record.llm_status === 'processing' ? (
              <div className="space-y-2">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="h-4 bg-gray-100 rounded animate-pulse" style={{ width: `${85 - i * 15}%` }} />
                ))}
              </div>
            ) : (
              <div className="bg-indigo-50 rounded-lg p-3 border border-indigo-100">
                <p className="text-sm text-gray-700 leading-relaxed">{record.summary}</p>
              </div>
            )}
          </div>
        )}

        {/* Weight */}
        <div>
          <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
            权重 <span className="text-indigo-500 normal-case font-normal">{weight} / 10</span>
          </label>
          <input
            type="range"
            min={1}
            max={10}
            value={weight}
            onChange={(e) => setWeight(Number(e.target.value))}
            disabled={isLocked}
            className="w-full accent-indigo-500 disabled:opacity-50"
          />
          <div className="flex justify-between text-xs text-gray-300 mt-1">
            <span>低</span>
            <span>高</span>
          </div>
        </div>

        {/* Tags */}
        <div>
          <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">标签</label>
          <input
            type="text"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            disabled={isLocked}
            placeholder="用逗号分隔，如：学习, 技术, 设计"
            className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-300 disabled:bg-gray-50 disabled:text-gray-400"
          />
        </div>

        {/* Source Info */}
        {(record.source_app || record.source_url) && (
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">来源</label>
            <div className="text-xs text-gray-400 space-y-1">
              {record.source_app && <p>应用：{record.source_app}</p>}
              {record.source_url && (
                <p className="truncate">URL：<a href={record.source_url} className="text-indigo-400 hover:underline">{record.source_url}</a></p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="px-4 py-3 border-t border-gray-100 flex justify-end gap-2">
        <button
          onClick={onBack}
          className="px-4 py-2 text-sm text-gray-500 hover:text-gray-700"
        >
          取消
        </button>
        <button
          onClick={handleSave}
          disabled={isLocked || saving}
          className="px-4 py-2 text-sm bg-indigo-500 text-white rounded-lg hover:bg-indigo-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {saving ? '保存中...' : '保存'}
        </button>
      </div>
    </div>
  )
}
