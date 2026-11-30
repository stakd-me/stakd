"use client";

import { formatPercent, formatPoints } from "@/lib/utils";
import { axisTicks, tooltipBase } from "@/components/charts/chart-kit";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AccessibleChartFrame } from "@/components/ui/accessible-chart-frame";
import { useChartTheme, withAlpha } from "@/hooks/use-chart-theme";
import { useTranslation } from "@/hooks/use-translation";
import {
  Chart as ChartJS,
  BarElement,
  CategoryScale,
  LinearScale,
  Tooltip as ChartTooltip,
  Legend as ChartLegend,
} from "chart.js";
import { Bar } from "react-chartjs-2";

ChartJS.register(BarElement, CategoryScale, LinearScale, ChartTooltip, ChartLegend);

interface TargetVsCurrentDatum {
  name: string;
  Target: number;
  Current: number;
}

interface TargetVsCurrentChartSectionProps {
  chartData: TargetVsCurrentDatum[];
  summary: string;
}

export function TargetVsCurrentChartSection({
  chartData,
  summary,
}: TargetVsCurrentChartSectionProps) {
  const { t } = useTranslation();
  const chartTheme = useChartTheme();

  if (chartData.length === 0) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("rebalance.targetVsCurrent")}</CardTitle>
      </CardHeader>
      <CardContent>
        <AccessibleChartFrame
          title={t("rebalance.targetVsCurrent")}
          summary={summary}
        >
          <div className="h-80">
            <Bar
              data={{
                labels: chartData.map((datum) => datum.name),
                datasets: [
                  {
                    label: t("rebalance.targetLabel"),
                    data: chartData.map((datum) => datum.Target),
                    backgroundColor: withAlpha(chartTheme.tickColor, 0.45),
                    borderRadius: 6,
                    maxBarThickness: 28,
                  },
                  {
                    label: t("rebalance.currentLabel"),
                    data: chartData.map((datum) => datum.Current),
                    backgroundColor: chartTheme.series[0],
                    borderRadius: 6,
                    maxBarThickness: 28,
                  },
                ],
              }}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: "index", intersect: false },
                plugins: {
                  legend: {
                    labels: {
                      color: chartTheme.tickColor,
                      usePointStyle: true,
                      pointStyle: "circle",
                      boxWidth: 8,
                      boxHeight: 8,
                      font: { family: chartTheme.fontSans, size: 12 },
                    },
                  },
                  tooltip: {
                    ...tooltipBase(chartTheme),
                    callbacks: {
                      footer: (items) => {
                        const datum = chartData[items[0]?.dataIndex ?? -1];
                        if (!datum) return "";
                        return t("charts.drift", { points: formatPoints(datum.Current - datum.Target, 1, true) });
                      },
                      label: (item) =>
                        ` ${item.dataset.label}  ${formatPercent(item.raw as number, { digits: 1 })}`,
                    },
                  },
                },
                scales: {
                  x: {
                    grid: { display: false },
                    border: { display: false },
                    ticks: { color: chartTheme.tickColor, font: { family: chartTheme.fontSans, size: 12 } },
                  },
                  y: {
                    grid: { color: chartTheme.gridColor },
                    border: { display: false },
                    ticks: {
                      ...axisTicks(chartTheme),
                      callback: (value) => `${value}%`,
                    },
                  },
                },
              }}
            />
          </div>
        </AccessibleChartFrame>
      </CardContent>
    </Card>
  );
}
