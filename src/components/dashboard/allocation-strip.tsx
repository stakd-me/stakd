"use client";

import { useMemo, useState } from "react";
import { AccessibleChartFrame } from "@/components/ui/accessible-chart-frame";
import { useTranslation } from "@/hooks/use-translation";
import { usePrivacy } from "@/hooks/use-privacy";
import { cn, formatPercent, formatUsd } from "@/lib/utils";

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
  value: number;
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
    value: item.value,
    color: seriesVar(i),
  }));
  if (rest.length > 0) {
    const restValue = rest.reduce((sum, item) => sum + item.value, 0);
    segments.push({
      key: "__others",
      label: `${othersLabel} (${rest.length})`,
      percent: (restValue / total) * 100,
      value: restValue,
      color: seriesVar(NAMED),
    });
  }
  return segments;
}

/**
 * The portfolio's composition as one 100% bar: one glance answers "what
 * is this portfolio made of". Hover a segment (or its legend entry) for its
 * value and share.
 */
export function AllocationStrip({ segments }: { segments: StripSegment[] }) {
  const { t } = useTranslation();
  const { mask } = usePrivacy();
  const [hovered, setHovered] = useState<string | null>(null);
  const summary = useMemo(
    () => segments.map((s) => `${s.label} ${formatPercent(s.percent, { digits: 1 })}`).join(", "),
    [segments]
  );

  if (segments.length === 0) return null;

  // Where the hovered segment's centre sits, for the tooltip.
  let offset = 0;
  let hoveredCentre = 0;
  for (const s of segments) {
    if (s.key === hovered) hoveredCentre = offset + s.percent / 2;
    offset += s.percent;
  }
  const active = segments.find((s) => s.key === hovered) ?? null;

  return (
    <div className="space-y-3">
      <AccessibleChartFrame title={t("dashboard.allocationStripLabel")} summary={summary}>
        <div className="relative" onMouseLeave={() => setHovered(null)}>
          <div className="flex h-3 w-full gap-[3px]">
            {segments.map((s) => (
              <div
                key={s.key}
                className={cn(
                  "h-full rounded-full transition-opacity duration-[120ms] ease-out",
                  hovered && hovered !== s.key && "opacity-40"
                )}
                style={{ width: `${s.percent}%`, backgroundColor: s.color }}
                onMouseEnter={() => setHovered(s.key)}
              />
            ))}
          </div>
          {active ? (
            <div
              className="pointer-events-none absolute bottom-full z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded-[10px] border border-[var(--chart-tooltip-border)] bg-[var(--chart-tooltip-bg)] px-3 py-2 text-[var(--chart-tooltip-text)] shadow-overlay"
              style={{ left: `${Math.min(Math.max(hoveredCentre, 8), 92)}%` }}
              aria-hidden="true"
            >
              <div className="flex items-center gap-2 text-caption font-semibold">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: active.color }} />
                {active.label}
              </div>
              <div className="mt-1 font-mono text-num-sm tabular">
                {mask(formatUsd(active.value))} · {formatPercent(active.percent, { digits: 1 })}
              </div>
            </div>
          ) : null}
        </div>
      </AccessibleChartFrame>
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5" aria-hidden="true">
        {segments.map((s) => (
          <li
            key={s.key}
            className={cn(
              "flex items-center gap-1.5 transition-opacity duration-[120ms] ease-out",
              hovered && hovered !== s.key && "opacity-50"
            )}
            onMouseEnter={() => setHovered(s.key)}
            onMouseLeave={() => setHovered(null)}
          >
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
            <span className="text-caption text-text-secondary">{s.label}</span>
            <span className="font-mono text-num-sm tabular text-text-subtle">
              {formatPercent(s.percent, { digits: 1 })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
