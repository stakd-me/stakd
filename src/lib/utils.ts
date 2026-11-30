import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * The design system renames the font-size scale, and tailwind-merge only
 * knows Tailwind's default names. Without this, `text-body` looks like a
 * colour class to it, so `cn("text-accent-ink", "text-body")` silently
 * dropped the colour — which is exactly how the accent button ended up
 * with an unreadable label.
 */
const FONT_SIZES = [
  "display-lg",
  "display-sm",
  "heading",
  "label",
  "body",
  "caption",
  "num-xl",
  "num-lg",
  "num-md",
  "num-sm",
  "meta",
];

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: FONT_SIZES }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * One number locale for every figure. Display formatters used to hard-code
 * "en-US" while useCurrency() followed the UI locale, so a de/vi band showed
 * "1.234,56 US$" next to "$1,234.56". The preferences store pushes the
 * locale here (see store.ts); tests and server code keep the en-US default.
 */
let numberLocale = "en-US";

export function setNumberLocale(locale: string): void {
  numberLocale = locale;
}

export function getNumberLocale(): string {
  return numberLocale;
}

function formatUsdWithPrecision(
  value: number,
  minimumFractionDigits: number,
  maximumFractionDigits: number
): string {
  return new Intl.NumberFormat(numberLocale, {
    style: "currency",
    currency: "USD",
    minimumFractionDigits,
    maximumFractionDigits,
  }).format(value);
}

export function formatUsd(value: number): string {
  return formatUsdWithPrecision(value, 2, 2);
}

/**
 * Adaptive USD formatter for token unit prices.
 * Keeps precision for tiny prices while avoiding noisy decimals for larger ones.
 */
export function formatUsdPrice(value: number): string {
  if (!Number.isFinite(value)) return "$0.00";

  const abs = Math.abs(value);
  if (abs === 0) return "$0.00";
  if (abs >= 1_000) return formatUsdWithPrecision(value, 2, 2);
  if (abs >= 1) return formatUsdWithPrecision(value, 2, 4);
  if (abs >= 0.01) return formatUsdWithPrecision(value, 2, 6);
  if (abs >= 0.0001) return formatUsdWithPrecision(value, 4, 8);
  if (abs >= 0.000001) return formatUsdWithPrecision(value, 6, 10);

  return value < 0 ? "-<$0.000001" : "<$0.000001";
}

export function formatCompactUsd(value: number): string {
  if (!Number.isFinite(value) || value === 0) return formatUsdWithPrecision(0, 0, 0);
  if (Math.abs(value) < 1) return formatUsdWithPrecision(value, 2, 2);
  return new Intl.NumberFormat(numberLocale, {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

/** "+1,234.56 US$" / "−1.234,56 US$": a gain or a loss, signed in the UI locale. Zero is unsigned. */
export function formatSignedUsd(value: number): string {
  return new Intl.NumberFormat(numberLocale, {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    signDisplay: "exceptZero",
  }).format(Number.isFinite(value) ? value : 0);
}

/**
 * A percent figure already scaled to 0–100 (12.5 → "12.5%"), in the UI
 * locale. `signed` for a change ("+3.2%"), unsigned for a share.
 */
export function formatPercent(
  value: number,
  options: { digits?: number; signed?: boolean } = {}
): string {
  const { digits = 2, signed = false } = options;
  return new Intl.NumberFormat(numberLocale, {
    style: "percent",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    signDisplay: signed ? "exceptZero" : "auto",
  }).format(Number.isFinite(value) ? value / 100 : 0);
}

/** Percentage points, for a gap between two shares: "+4.2 pp" (or "4.2 pp" unsigned). */
export function formatPoints(value: number, digits = 1, signed = true): string {
  const n = new Intl.NumberFormat(numberLocale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    signDisplay: signed ? "exceptZero" : "auto",
  }).format(Number.isFinite(value) ? value : 0);
  return `${n}\u00a0pp`;
}

export function formatCrypto(value: number | string, decimals = 6): string {
  const num = typeof value === "string" ? parseFloat(value) : value;
  if (num === 0) return "0";
  if (num < 0.000001) return "<0.000001";
  return num.toLocaleString(numberLocale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}

export function shortenAddress(address: string, chars = 4): string {
  return `${address.slice(0, chars + 2)}...${address.slice(-chars)}`;
}

/** Returns current local datetime as a string suitable for datetime-local inputs (YYYY-MM-DDTHH:mm) */
export function toLocalDatetimeString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const h = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${d}T${h}:${min}`;
}

/** "5 min ago" in the UI locale (was English-only). */
export function formatTimeAgo(date: Date, now: number = Date.now()): string {
  const rtf = new Intl.RelativeTimeFormat(numberLocale, { numeric: "auto", style: "short" });
  const seconds = Math.round((date.getTime() - now) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 60) return rtf.format(0, "second");
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), "hour");
  return rtf.format(Math.round(seconds / 86400), "day");
}

export function formatCurrency(value: number): string {
  return formatUsd(value);
}

export async function downloadFile(url: string, filename: string): Promise<void> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Export failed");
  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = blobUrl;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(blobUrl);
}
