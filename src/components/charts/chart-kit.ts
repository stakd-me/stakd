import type { ChartOptions, Plugin, TooltipOptions } from "chart.js";
import type { ChartTheme } from "@/hooks/use-chart-theme";

/**
 * Shared chart behaviour: hovering anywhere over the plot picks the nearest
 * day (not just a dot under the pointer), draws a vertical guide there and
 * shows one tooltip with every series for that day.
 */

export const crosshairPlugin: Plugin = {
  id: "crosshair",
  afterDatasetsDraw(chart) {
    const active = chart.tooltip?.getActiveElements?.() ?? [];
    if (active.length === 0) return;
    const { ctx, chartArea } = chart;
    const x = active[0].element.x;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x, chartArea.top);
    ctx.lineTo(x, chartArea.bottom);
    ctx.lineWidth = 1;
    ctx.strokeStyle = (chart.options.plugins as { crosshair?: { color?: string } } | undefined)?.crosshair?.color ?? "rgba(139,147,163,0.5)";
    ctx.setLineDash([3, 3]);
    ctx.stroke();
    ctx.restore();
  },
};

export function tooltipBase(theme: ChartTheme): Partial<TooltipOptions<"line" | "bar" | "doughnut">> {
  return {
    backgroundColor: theme.tooltipBg,
    titleColor: theme.tooltipText,
    bodyColor: theme.tooltipText,
    footerColor: theme.tickColor,
    borderColor: theme.tooltipBorder,
    borderWidth: 1,
    cornerRadius: 10,
    padding: 12,
    boxPadding: 6,
    usePointStyle: true,
    titleFont: { family: theme.fontSans, size: 12, weight: 600 },
    bodyFont: { family: theme.fontMono, size: 12 },
    footerFont: { family: theme.fontSans, size: 11, weight: 400 },
    titleMarginBottom: 8,
    bodySpacing: 6,
    footerMarginTop: 8,
    caretSize: 0,
  };
}

/** Index-mode hover for line and bar charts, with the crosshair colour. */
export function hoverOptions(theme: ChartTheme): Pick<ChartOptions<"line">, "interaction" | "hover"> & {
  plugins: { crosshair: { color: string } };
} {
  return {
    interaction: { mode: "index", intersect: false },
    hover: { mode: "index", intersect: false },
    plugins: { crosshair: { color: theme.tickColor } },
  };
}

export function axisTicks(theme: ChartTheme) {
  return { color: theme.tickColor, font: { family: theme.fontMono, size: 11 }, autoSkipPadding: 18 };
}
