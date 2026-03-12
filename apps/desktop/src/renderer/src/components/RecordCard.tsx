import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import "dayjs/locale/zh-cn";
import type { Record } from "@inspire-recorder/shared";

dayjs.extend(relativeTime);
dayjs.locale("zh-cn");

interface Props {
  record: Record;
  onClick: () => void;
}

const TYPE_ICONS: Record<string, string> = {
  text: "📝",
  image: "🖼️",
  screenshot: "📸",
  url: "🔗",
};

const LLM_STATUS_CONFIG: Record<string, { label: string; className: string }> =
  {
    pending: { label: "待分析", className: "bg-gray-100 text-gray-500" },
    processing: {
      label: "分析中",
      className: "bg-blue-100 text-blue-600 animate-pulse",
    },
    completed: { label: "已分析", className: "bg-green-100 text-green-600" },
    failed: { label: "失败", className: "bg-red-100 text-red-500" },
    skipped: { label: "跳过", className: "bg-gray-100 text-gray-400" },
  };

export function RecordCard({ record, onClick }: Props): JSX.Element {
  const llmConfig =
    LLM_STATUS_CONFIG[record.llm_status] ?? LLM_STATUS_CONFIG.pending;
  const tags = Array.isArray(record.tags)
    ? record.tags
    : JSON.parse(String(record.tags) || "[]");

  return (
    <div
      className="group cursor-pointer rounded-xl border border-gray-100 bg-white p-2 shadow-sm hover:shadow-md hover:border-indigo-200 transition-all duration-200"
      onClick={onClick}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1.5">
            <span className="text-sm">{TYPE_ICONS[record.type] ?? "📄"}</span>
            <span className="text-xs text-gray-400">
              {dayjs(record.created_at).fromNow()}
            </span>
            {record.source_app && (
              <span className="text-xs text-gray-300">
                · {record.source_app}
              </span>
            )}
          </div>

          <p className="text-sm text-gray-800 line-clamp-3 leading-relaxed">
            {record.content}
          </p>

          {record.summary && (
            <p className="mt-2 text-xs text-gray-500 line-clamp-2 leading-relaxed border-l-2 border-indigo-200 pl-2">
              {record.summary}
            </p>
          )}

          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-2">
              {tags.slice(0, 3).map((tag: string) => (
                <span
                  key={tag}
                  className="text-xs bg-indigo-50 text-indigo-500 px-1.5 py-0.5 rounded-full"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col items-end gap-2 shrink-0">
          <span
            className={`text-xs px-2 py-0.5 rounded-full font-medium ${llmConfig.className}`}
          >
            {llmConfig.label}
          </span>
        </div>
      </div>
    </div>
  );
}
