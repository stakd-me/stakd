"use client";

import { memo } from "react";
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
import { formatSignedUsd, formatCompactUsd } from "@/lib/utils";
import { axisTicks, crosshairPlugin, hoverOptions, tooltipBase } from "@/components/charts/chart-kit";
import { useChartTheme, withAlpha } from "@/hooks/use-chart-theme";
import { useTranslation } from "@/hooks/use-translation";
import { usePrivacy } from "@/hooks/use-privacy";

ChartJS.register(LineElement, PointElement, LinearScale, CategoryScale, Tooltip, Filler);

export interface RealizedPlPoint {
  date: string;
  cumulativePL: number;
  symbol: string;
  pl: number;
}

interface Props {
  timeline: RealizedPlPoint[];
  totalRealizedPL: number;
  cumulativeLabel: string;
}

export const RealizedPlLineChart = memo(function RealizedPlLineChart({
  timeline,
  totalRealizedPL,
  cumulativeLabel,
}: Props) {
  const { mask } = usePrivacy();
  const chartTheme = useChartTheme();
  const { formatDate } = useTranslation();
  const isPositive = totalRealizedPL >= 0;
  const lineColor = isPositive ? chartTheme.positive : chartTheme.negative;
  const fillColor = withAlpha(lineColor, 0.12);
  const hover = hoverOptions(chartTheme);

  return (
    <div className="h-64">
      <Line
        plugins={[crosshairPlugin]}
        data={{
          labels: timeline.map((p) => formatDate(new Date(p.date), { month: "short", day: "numeric" })),
          datasets: [
            {
              data: timeline.map((p) => p.cumulativePL),
              borderColor: lineColor,
              borderWidth: 2,
              fill: true,
              backgroundColor: fillColor,
              tension: 0.3,
              pointRadius: 0,
              pointHoverRadius: 4,
              pointBackgroundColor: lineColor,
              pointHitRadius: 10,
            },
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
              ...tooltipBase(chartTheme),
              callbacks: {
                afterLabel: (item) => {
                  const point = timeline[item.dataIndex];
                  return point ? ` ${point.symbol}  ${mask(formatSignedUsd(point.pl))}` : "";
                },
                title: (items) => {
                  const idx = items[0].dataIndex;
                  const point = timeline[idx];
                  if (!point) return "";
                  return `${formatDate(new Date(point.date))} — ${point.symbol}`;
                },
                label: (item) => ` ${cumulativeLabel}  ${mask(formatSignedUsd(item.raw as number))}`,
              },
            },
          },
          scales: {
            x: {
              grid: { display: false },
              border: { display: false },
              ticks: { ...axisTicks(chartTheme), maxTicksLimit: 8, maxRotation: 0 },
            },
            y: {
              grid: { color: chartTheme.gridColor },
              border: { display: false },
              ticks: {
                ...axisTicks(chartTheme),
                callback: (value) => mask(formatCompactUsd(value as number)),
              },
            },
          },
        }}
      />
    </div>
  );
});
