import { useEffect, useState } from "react";
import type { PeriodFilter, StatsResult } from "@inspire-recorder/shared";

interface Props {
  period: PeriodFilter;
}

const TYPE_LABELS: Record<string, string> = {
  text: "文字",
  image: "图片",
  screenshot: "截图",
  url: "链接",
};

export function StatsCard({ period }: Props): JSX.Element {
  const [stats, setStats] = useState<StatsResult | null>(null);

  useEffect(() => {
    window.api["record:stats"](period).then(setStats).catch(console.error);
    console.log(">>stats", stats);
  }, [period]);

  return null as any;
}
