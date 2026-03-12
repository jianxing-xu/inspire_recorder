import { useEffect, useCallback, useState } from "react";
import { useRecordsStore } from "../stores/records-store";
import { useTaskStore } from "../stores/task-store";
import { RecordCard } from "../components/RecordCard";
import { PeriodFilter } from "../components/PeriodFilter";
import { StatsCard } from "../components/StatsCard";
import { SyncIndicator } from "../components/SyncIndicator";
import { useSyncStore } from "../stores/sync-store";
import type { PeriodFilter as PeriodFilterType } from "@inspire-recorder/shared";

interface Props {
  onSelectRecord: (id: string) => void;
}

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}

export function HomePage({ onSelectRecord }: Props): JSX.Element {
  const {
    records,
    period,
    keyword,
    loading,
    setPeriod,
    setKeyword,
    fetchRecords,
  } = useRecordsStore();
  const { setTasks } = useTaskStore();
  const { setSyncStatus } = useSyncStore();

  const debouncedKeyword = useDebounce(keyword, 300);

  useEffect(() => {
    fetchRecords();
  }, [debouncedKeyword]);

  useEffect(() => {
    fetchRecords();
  }, []);

  useEffect(() => {
    const unsubTasks = window.api.onTaskQueueUpdate((tasks) => {
      setTasks(tasks);
      fetchRecords();
    });
    const unsubSync = window.api.onSyncStatusUpdate((status) => {
      setSyncStatus(status);
    });
    return () => {
      unsubTasks();
      unsubSync();
    };
  }, []);

  const handlePeriodChange = useCallback(
    (p: PeriodFilterType) => {
      setPeriod(p);
    },
    [setPeriod],
  );

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="p-2">
          <div className="flex items-center gap-2">
            <div>
              <h1 className="text-sm font-bold text-gray-800">⚡ Inspire</h1>
            </div>
            <div className="flex-1 relative">
              <input
                type="text"
                placeholder="search..."
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                className="w-full px-4 py-1.5 text-sm rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:border-transparent"
              />
            </div>
            <SyncIndicator />
          </div>
          <PeriodFilter value={period} onChange={handlePeriodChange} />
        </header>

        <div className="flex-1 overflow-hidden flex flex-col p-2 gap-2">
          <StatsCard period={period} />

          {loading ? (
            <div className="flex-1 flex items-center justify-center">
              <div className="flex flex-col items-center gap-2 text-gray-400">
                <div className="w-6 h-6 border-2 border-indigo-300 border-t-transparent rounded-full animate-spin" />
                <span className="text-sm">加载中...</span>
              </div>
            </div>
          ) : records.length === 0 ? (
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center text-gray-400">
                <p className="text-4xl mb-3">⚡</p>
                <p className="text-sm">还没有记录</p>
                <p className="text-xs mt-1">
                  选中任意文字后点击 Record 按钮开始记录
                </p>
              </div>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto">
              <div className="flex flex-col gap-2">
                {records.map((record) => (
                  <RecordCard
                    key={record.id}
                    record={record}
                    onClick={() => onSelectRecord(record.id)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
