"use client";

import { useMemo, memo } from "react";
import {
  Chart as ChartJS,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Tooltip,
  Filler,
} from "chart.js";
import { Line } from "react-chartjs-2";
import { formatUsd, formatCompactUsd, formatSignedUsd, formatPercent } from "@/lib/utils";
import { useChartTheme, withAlpha } from "@/hooks/use-chart-theme";
import { useTranslation } from "@/hooks/use-translation";
import { usePrivacy } from "@/hooks/use-privacy";
import { axisTicks, crosshairPlugin, hoverOptions, tooltipBase } from "@/components/charts/chart-kit";

ChartJS.register(LineElement, PointElement, LinearScale, CategoryScale, Tooltip, Filler);

interface HistoryData {
  date: string;
  value: number;
}

interface PortfolioLineChartProps {
  data: HistoryData[];
  /** "If you had only held BTC", one value per point. */
  benchmark?: number[] | null;
  className?: string;
}

/**
 * Portfolio value over time. Hover anywhere: the tooltip gives the day's
 * value, the change since the start of the range and, when the benchmark is
 * on, what holding only BTC would be worth that day.
 */
export const PortfolioLineChart = memo(function PortfolioLineChart({
  data,
  benchmark,
  className = "h-64",
}: PortfolioLineChartProps) {
  const { mask } = usePrivacy();
  const theme = useChartTheme();
  const { t, formatDate } = useTranslation();

  const points = useMemo(() => {
    const out: { date: string; value: number; bench: number | null }[] = [];
    data.forEach((point, i) => {
      if (typeof point.date !== "string" || point.date.length === 0 || !Number.isFinite(point.value)) return;
      const bench = benchmark?.[i];
      out.push({ date: point.date, value: point.value, bench: typeof bench === "number" && Number.isFinite(bench) ? bench : null });
    });
    return out;
  }, [data, benchmark]);
  const compactSeries = points.length <= 2;
  const showBenchmark = points.some((p) => p.bench !== null);
  const line = theme.series[0];

  const labels = useMemo(
    () =>
      points.map((d) => {
        const date = new Date(d.date);
        const sameYear = date.getFullYear() === new Date().getFullYear();
        return formatDate(
          date,
          sameYear ? { month: "short", day: "numeric" } : { month: "short", year: "2-digit" }
        );
      }),
    [points, formatDate]
  );

  const first = points[0]?.value ?? 0;
  const hover = hoverOptions(theme);

  return (
    <div className={className}>
      <Line
        plugins={[crosshairPlugin]}
        data={{
          labels,
          datasets: [
            {
              label: t("charts.portfolioValue"),
              data: points.map((d) => d.value),
              borderColor: line,
              borderWidth: 2.5,
              fill: "origin",
              backgroundColor: withAlpha(line, 0.08),
              tension: 0.25,
              pointRadius: compactSeries ? 4 : 0,
              pointHoverRadius: 5,
              pointBackgroundColor: line,
              pointHoverBorderColor: theme.tooltipBg,
              pointHoverBorderWidth: 2,
              order: 1,
            },
            ...(showBenchmark
              ? [
                  {
                    label: t("charts.btcOnly"),
                    data: points.map((d) => d.bench),
                    borderColor: theme.tickColor,
                    borderWidth: 1.5,
                    borderDash: [5, 5],
                    fill: false,
                    tension: 0.25,
                    pointRadius: 0,
                    pointHoverRadius: 4,
                    pointBackgroundColor: theme.tickColor,
                    order: 2,
                  },
                ]
              : []),
          ],
        }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          interaction: hover.interaction,
          hover: hover.hover,
          plugins: {
            ...hover.plugins,
            legend: { display: false },
            tooltip: {
              ...tooltipBase(theme),
              callbacks: {
                title: (items) => {
                  const point = points[items[0]?.dataIndex ?? -1];
                  return point
                    ? formatDate(new Date(point.date), { weekday: "short", month: "short", day: "numeric", year: "numeric" })
                    : "";
                },
                label: (item) => {
                  const value = item.raw as number | null;
                  if (value === null) return "";
                  return ` ${item.dataset.label}  ${mask(formatUsd(value))}`;
                },
                footer: (items) => {
                  const point = points[items[0]?.dataIndex ?? -1];
                  if (!point) return "";
                  const lines: string[] = [];
                  if (first > 0 && items[0].dataIndex > 0) {
                    const change = point.value - first;
                    lines.push(
                      t("charts.sinceRangeStart", {
                        amount: mask(formatSignedUsd(change)),
                        percent: formatPercent((change / first) * 100, { signed: true }),
                      })
                    );
                  }
                  if (point.bench !== null && point.bench > 0) {
                    lines.push(
                      t("charts.vsBtcOnly", { amount: mask(formatSignedUsd(point.value - point.bench)) })
                    );
                  }
                  return lines;
                },
              },
            },
          },
          scales: {
            x: {
              grid: { display: false },
              border: { display: false },
              ticks: { ...axisTicks(theme), maxTicksLimit: 7, maxRotation: 0 },
            },
            y: {
              grid: { color: theme.gridColor },
              border: { display: false },
              ticks: {
                ...axisTicks(theme),
                maxTicksLimit: 5,
                callback: (value) => mask(formatCompactUsd(value as number)),
              },
            },
          },
        }}
      />
    </div>
  );
});
