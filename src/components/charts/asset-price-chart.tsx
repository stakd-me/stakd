"use client";

import { memo, useMemo } from "react";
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
import { formatCompactUsd, formatCrypto, formatPercent, formatUsdPrice } from "@/lib/utils";
import { axisTicks, crosshairPlugin, hoverOptions, tooltipBase } from "@/components/charts/chart-kit";
import { useChartTheme, withAlpha } from "@/hooks/use-chart-theme";
import { useTranslation } from "@/hooks/use-translation";
import { usePrivacy } from "@/hooks/use-privacy";

ChartJS.register(LineElement, PointElement, LinearScale, CategoryScale, Tooltip, Filler);

export interface TradeMarker {
  /** YYYY-MM-DD */
  day: string;
  direction: "in" | "out";
  price: number;
  quantity: number;
  label: string;
}

interface AssetPriceChartProps {
  closes: [string, number][];
  markers: TradeMarker[];
  /** Current average cost; drawn as a dashed rule when above zero. */
  avgCost: number;
}

/**
 * Daily closes with the user's own trades on top: a triangle up where units
 * came in, down where they left, at the price actually paid. Direction is
 * carried by shape, not colour — buying is not a gain.
 */
export const AssetPriceChart = memo(function AssetPriceChart({
  closes,
  markers,
  avgCost,
}: AssetPriceChartProps) {
  const theme = useChartTheme();
  const { t, formatDate } = useTranslation();
  const { mask } = usePrivacy();

  const { labels, prices, ins, outs, markerAt } = useMemo(() => {
    const index = new Map(closes.map(([day], i) => [day, i]));
    const inSeries: (number | null)[] = closes.map(() => null);
    const outSeries: (number | null)[] = closes.map(() => null);
    const at = new Map<string, TradeMarker[]>();
    for (const marker of markers) {
      const i = index.get(marker.day);
      if (i === undefined) continue;
      const series = marker.direction === "in" ? inSeries : outSeries;
      series[i] = marker.price;
      const list = at.get(`${marker.direction}:${i}`) ?? [];
      list.push(marker);
      at.set(`${marker.direction}:${i}`, list);
    }
    const thisYear = new Date().getFullYear();
    return {
      labels: closes.map(([day]) => {
        const date = new Date(`${day}T00:00:00Z`);
        return formatDate(
          date,
          date.getUTCFullYear() === thisYear
            ? { month: "numeric", day: "numeric" }
            : { month: "numeric", day: "numeric", year: "2-digit" }
        );
      }),
      prices: closes.map(([, price]) => price),
      ins: inSeries,
      outs: outSeries,
      markerAt: at,
    };
  }, [closes, markers, formatDate]);

  const markerColor = theme.tooltipText;
  const line = theme.series[0];
  const hover = hoverOptions(theme);

  return (
    <div className="h-72">
      <Line
        plugins={[crosshairPlugin]}
        data={{
          labels,
          datasets: [
            {
              label: t("asset.price"),
              data: prices,
              borderColor: line,
              backgroundColor: withAlpha(line, 0.08),
              borderWidth: 2,
              fill: true,
              tension: 0.2,
              pointRadius: 0,
              pointHoverRadius: 4,
              pointHitRadius: 6,
              pointBackgroundColor: line,
              order: 3,
            },
            {
              label: t("asset.avgCost"),
              data: avgCost > 0 ? prices.map(() => avgCost) : [],
              borderColor: theme.tooltipText,
              borderWidth: 1,
              borderDash: [4, 4],
              pointRadius: 0,
              pointHoverRadius: 0,
              pointHitRadius: 0,
              fill: false,
              order: 2,
            },
            {
              label: t("asset.inflow"),
              data: ins,
              showLine: false,
              pointStyle: "triangle",
              pointRadius: 6,
              pointHoverRadius: 8,
              pointBackgroundColor: markerColor,
              pointBorderColor: markerColor,
              order: 1,
            },
            {
              label: t("asset.outflow"),
              data: outs,
              showLine: false,
              pointStyle: "triangle",
              pointRotation: 180,
              pointRadius: 6,
              pointHoverRadius: 8,
              pointBackgroundColor: theme.tooltipBg,
              pointBorderColor: markerColor,
              pointBorderWidth: 2,
              order: 1,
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
              ...tooltipBase(theme),
              filter: (item) => item.raw !== null && item.datasetIndex !== 1,
              callbacks: {
                title: (items) => {
                  const day = closes[items[0]?.dataIndex ?? -1]?.[0];
                  return day
                    ? formatDate(new Date(`${day}T00:00:00Z`), { month: "short", day: "numeric", year: "numeric" })
                    : "";
                },
                footer: (items) => {
                  const price = prices[items[0]?.dataIndex ?? -1];
                  if (!(avgCost > 0) || !price) return "";
                  return t("charts.vsAvgCost", {
                    avg: formatUsdPrice(avgCost),
                    percent: formatPercent((price / avgCost - 1) * 100, { signed: true }),
                  });
                },
                label: (item) => {
                  if (item.datasetIndex === 0) return ` ${t("asset.close")}  ${formatUsdPrice(item.raw as number)}`;
                  const direction = item.datasetIndex === 2 ? "in" : "out";
                  const list = markerAt.get(`${direction}:${item.dataIndex}`) ?? [];
                  return list.map(
                    (m) => `${m.label} ${mask(formatCrypto(m.quantity))} @ ${formatUsdPrice(m.price)}`
                  );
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
                maxTicksLimit: 6,
                callback: (value) =>
                  Math.abs(value as number) < 1 ? formatUsdPrice(value as number) : formatCompactUsd(value as number),
              },
            },
          },
        }}
      />
    </div>
  );
});
