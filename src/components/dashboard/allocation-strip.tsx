"use client";

import { useMemo } from "react";
import { AccessibleChartFrame } from "@/components/ui/accessible-chart-frame";
import { useTranslation } from "@/hooks/use-translation";
import { formatPercent } from "@/lib/utils";

export interface StripItem {
  key: string;
  symbol: string;
  value: number;
}

/** Seven named series; the eighth is always the Others bucket. */
const NAMED = 7;

export function seriesVar(index: number): string {
  return `var(--chart-series-${Math.min(index, NAMED) + 1})`;
}

export interface StripSegment {
  key: string;
  label: string;
  percent: number;
  color: string;
}

export function buildStripSegments(items: StripItem[], othersLabel: string): StripSegment[] {
  const total = items.reduce((sum, item) => sum + Math.max(item.value, 0), 0);
  if (total <= 0) return [];
  const sorted = [...items].filter((i) => i.value > 0).sort((a, b) => b.value - a.value);
  const named = sorted.length > NAMED + 1 ? sorted.slice(0, NAMED) : sorted;
  const rest = sorted.slice(named.length);
  const segments = named.map((item, i) => ({
    key: item.key,
    label: item.symbol,
    percent: (item.value / total) * 100,
    color: seriesVar(i),
  }));
  if (rest.length > 0) {
    const restValue = rest.reduce((sum, item) => sum + item.value, 0);
    segments.push({
      key: "__others",
      label: `${othersLabel} (${rest.length})`,
      percent: (restValue / total) * 100,
      color: seriesVar(NAMED),
    });
  }
  return segments;
}

/**
 * The portfolio's composition as one 100% bar: one glance answers "what
 * is this portfolio made of" without a pie's angle-reading. Replaces the
 * dashboard's pie chart.
 */
export function AllocationStrip({ segments }: { segments: StripSegment[] }) {
  const { t } = useTranslation();
  const summary = useMemo(
    () => segments.map((s) => `${s.label} ${formatPercent(s.percent, { digits: 1 })}`).join(", "),
    [segments]
  );

  if (segments.length === 0) return null;

  return (
    <div className="space-y-3">
      <AccessibleChartFrame title={t("dashboard.allocationStripLabel")} summary={summary}>
        <div className="flex h-3 w-full gap-px bg-bg-page">
          {segments.map((s) => (
            <div
              key={s.key}
              className="h-full"
              style={{ width: `${s.percent}%`, backgroundColor: s.color }}
            />
          ))}
        </div>
      </AccessibleChartFrame>
      <ul className="flex flex-wrap gap-x-4 gap-y-1" aria-hidden="true">
        {segments.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: s.color }} />
            <span className="text-caption text-text-secondary">{s.label}</span>
            <span className="font-mono text-num-sm tabular text-text-muted">
              {formatPercent(s.percent, { digits: 1 })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
