"use client";

import { memo } from "react";
import {
  Chart as ChartJS,
  BarElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
} from "chart.js";
import { Bar } from "react-chartjs-2";
import { axisTicks, tooltipBase } from "@/components/charts/chart-kit";
import { useChartTheme } from "@/hooks/use-chart-theme";

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip, Legend);

interface CategoryData {
  category: string;
  percent: number;
}

export const CategoryBarChart = memo(function CategoryBarChart({
  data,
  allocationLabel,
}: {
  data: CategoryData[];
  allocationLabel: string;
}) {
  const chartTheme = useChartTheme();

  return (
    <div style={{ height: Math.max(120, data.length * 44 + 40) }}>
      <Bar
        data={{
          labels: data.map((cb) => cb.category),
          datasets: [
            {
              label: allocationLabel,
              data: data.map((cb) => cb.percent),
              backgroundColor: data.map(
                (_, index) => chartTheme.series[index % chartTheme.series.length]
              ),
              borderRadius: 6,
              borderSkipped: false,
              maxBarThickness: 22,
            },
          ],
        }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          indexAxis: "y",
          interaction: { mode: "index", intersect: false, axis: "y" },
          plugins: {
            legend: { display: false },
            tooltip: {
              ...tooltipBase(chartTheme),
              callbacks: {
                label: (item) => ` ${allocationLabel}  ${(item.raw as number).toFixed(1)}%`,
              },
            },
          },
          scales: {
            x: {
              grid: { color: chartTheme.gridColor },
              border: { display: false },
              ticks: { ...axisTicks(chartTheme), callback: (v) => `${v}%` },
            },
            y: {
              grid: { display: false },
              border: { display: false },
              ticks: { color: chartTheme.tickColor, font: { family: chartTheme.fontSans, size: 12 } },
            },
          },
        }}
      />
    </div>
  );
});
