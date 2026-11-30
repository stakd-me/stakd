"use client";

import { useMemo, useSyncExternalStore } from "react";
import { useTheme } from "next-themes";

/**
 * Chart colour comes from the same tokens as everything else.
 *
 * This used to be a table of hex literals branching on `resolvedTheme`,
 * in a blue-slate palette that did not match the app, while the
 * --chart-* custom properties in globals.css sat unread. Now the CSS is
 * the single source and this reads it back for the canvas, which cannot
 * resolve var() itself.
 */

export const SERIES_COUNT = 8;

const SERIES_VARS = Array.from(
  { length: SERIES_COUNT },
  (_, i) => `--chart-series-${i + 1}`
);

// Used for the first paint and on the server. These are the dark values,
// since dark is the default theme; the effect corrects them on mount.
const FALLBACK = {
  gridColor: "#1e222b",
  tickColor: "#8b93a3",
  tooltipBg: "#1e222b",
  tooltipText: "#f2f4f8",
  tooltipBorder: "#313745",
  positive: "#3ddc97",
  negative: "#ff6b6b",
  accent: "#d4ff5a",
  fontSans: "Inter, system-ui, sans-serif",
  fontMono: "'JetBrains Mono', ui-monospace, monospace",
  series: [
    "#8ab4ff",
    "#3ddc97",
    "#ffc857",
    "#ff9f5a",
    "#c49bff",
    "#5fd4e0",
    "#ff8fb8",
    "#8b93a3",
  ],
} as const;

export interface ChartTheme {
  isDark: boolean;
  gridColor: string;
  tickColor: string;
  tooltipBg: string;
  tooltipText: string;
  tooltipBorder: string;
  positive: string;
  negative: string;
  accent: string;
  /** Resolved font stacks for the canvas, which cannot read CSS variables. */
  fontSans: string;
  fontMono: string;
  /** The ONE categorical ordering. Index 7 is always the Others bucket. */
  series: readonly string[];
}

function readVar(name: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return value || fallback;
}

function readTheme(isDark: boolean): ChartTheme {
  return {
    isDark,
    gridColor: readVar("--chart-grid", FALLBACK.gridColor),
    tickColor: readVar("--chart-tick", FALLBACK.tickColor),
    tooltipBg: readVar("--chart-tooltip-bg", FALLBACK.tooltipBg),
    tooltipText: readVar("--chart-tooltip-text", FALLBACK.tooltipText),
    tooltipBorder: readVar("--chart-tooltip-border", FALLBACK.tooltipBorder),
    positive: readVar("--status-positive", FALLBACK.positive),
    negative: readVar("--status-negative", FALLBACK.negative),
    accent: readVar("--accent", FALLBACK.accent),
    fontSans: `${readVar("--font-inter", "Inter")}, system-ui, sans-serif`,
    fontMono: `${readVar("--font-jetbrains-mono", "'JetBrains Mono'")}, ui-monospace, monospace`,
    series: SERIES_VARS.map((name, i) => readVar(name, FALLBACK.series[i])),
  };
}

// The theme lives in <html>'s class/style, which next-themes changes after
// React renders. Treat those attributes as an external store so the canvas
// re-reads the tokens exactly when they change, instead of setting state
// from an effect.
function subscribeToRootAttributes(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class", "style", "data-theme"],
  });
  return () => observer.disconnect();
}

function rootThemeSnapshot(): string {
  const root = document.documentElement;
  return `${root.className}|${root.getAttribute("data-theme") ?? ""}|${root.getAttribute("style") ?? ""}`;
}

function serverThemeSnapshot(): string {
  return "";
}

export function useChartTheme(): ChartTheme {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme !== "light";
  const snapshot = useSyncExternalStore(
    subscribeToRootAttributes,
    rootThemeSnapshot,
    serverThemeSnapshot
  );

  // `snapshot` is the trigger: new class/style on <html> means new token values.
  return useMemo(
    () =>
      snapshot === ""
        ? { ...FALLBACK, isDark, series: [...FALLBACK.series] }
        : readTheme(isDark),
    [snapshot, isDark]
  );
}

/** Just the categorical scale, for callers that need nothing else. */
export function useChartSeries(): readonly string[] {
  return useChartTheme().series;
}

/**
 * Chart.js needs a concrete colour string, so translucent fills are built
 * from a token rather than written as a second literal that can drift
 * away from the line it sits under.
 */
export function withAlpha(color: string, alpha: number): string {
  const hex = color.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(hex)) {
    const value = Math.round(Math.min(Math.max(alpha, 0), 1) * 255)
      .toString(16)
      .padStart(2, "0");
    return `${hex}${value}`;
  }
  // rgb()/oklch() and friends: let the browser do the compositing.
  return `color-mix(in srgb, ${hex} ${Math.round(alpha * 100)}%, transparent)`;
}
