import dayjs from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime'
import 'dayjs/locale/zh-cn'
import { useSyncStore } from '../stores/sync-store'

dayjs.extend(relativeTime)
dayjs.locale('zh-cn')

export function SyncIndicator(): JSX.Element {
  const { syncing, lastSyncAt, error, triggerSync } = useSyncStore()

  return (
    <div className="flex items-center gap-2">
      {error && (
        <div className="w-2 h-2 rounded-full bg-red-500" title={error} />
      )}
      {syncing && (
        <div className="w-3 h-3 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
      )}
      {!syncing && lastSyncAt && (
        <span className="text-xs text-gray-400">{dayjs(lastSyncAt).fromNow()}同步</span>
      )}
      <button
        onClick={triggerSync}
        disabled={syncing}
        className="text-xs text-indigo-500 hover:text-indigo-700 disabled:opacity-50 transition-colors"
        title="手动同步"
      >
        ↻
      </button>
    </div>
  )
}
