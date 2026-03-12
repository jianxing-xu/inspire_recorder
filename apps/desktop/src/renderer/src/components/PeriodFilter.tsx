import type { PeriodFilter } from "@inspire-recorder/shared";

interface Props {
  value: PeriodFilter;
  onChange: (period: PeriodFilter) => void;
}

const PERIODS: { value: PeriodFilter; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "week", label: "Week" },
  { value: "halfmonth", label: "Half Month" },
  { value: "month", label: "Month" },
  { value: "quarter", label: "Quarter" },
  { value: "year", label: "Year" },
  { value: "all", label: "All" },
];

export function PeriodFilter({ value, onChange }: Props): JSX.Element {
  return (
    <div className="flex gap-1 pt-2">
      {PERIODS.map((p) => (
        <button
          key={p.value}
          onClick={() => onChange(p.value)}
          className={`text-left text-sm px-2 py-1 rounded-lg transition-all duration-150 ${
            value === p.value
              ? "bg-indigo-500 text-white font-medium shadow-sm"
              : "text-gray-600 hover:bg-gray-50 hover:text-indigo-600"
          }`}
        >
          {p.label}
        </button>
      ))}
    </div>
  );
}
