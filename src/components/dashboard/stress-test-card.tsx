"use client";

import { useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { useTranslation } from "@/hooks/use-translation";
import { usePrivacy } from "@/hooks/use-privacy";
import { assetBetas, stressTest, type DailyCloses } from "@/lib/services/insights";
import type { PortfolioBreakdownItem } from "@/hooks/use-portfolio";
import { cn, formatPercent, formatSignedUsd, formatUsd } from "@/lib/utils";

const DROPS = [10, 20, 40] as const;

interface StressTestCardProps {
  breakdown: PortfolioBreakdownItem[];
  closes: DailyCloses;
  stablecoins: Set<string>;
}

/**
 * "What if BTC falls": each other coin falls by its own measured beta to BTC
 * (90 days of daily closes), stablecoins hold. Answers how much of the
 * portfolio is really one bet.
 */
export function StressTestCard({ breakdown, closes, stablecoins }: StressTestCardProps) {
  const { t } = useTranslation();
  const { mask } = usePrivacy();
  const [drop, setDrop] = useState<(typeof DROPS)[number]>(20);
  const betas = useMemo(() => assetBetas(closes), [closes]);

  const result = useMemo(
    () =>
      stressTest({
        items: breakdown.map((b) => ({ symbol: b.symbol, coingeckoId: b.coingeckoId, value: b.value })),
        stablecoins,
        drop: drop / 100,
        betas,
      }),
    [breakdown, stablecoins, drop, betas]
  );

  const lossPct = result.before > 0 ? (result.loss / result.before) * 100 : 0;
  const btcShare = result.before > 0 ? (result.fromBtc / result.before) * 100 : 0;
  const altShare = result.before > 0 ? (result.fromAlts / result.before) * 100 : 0;

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-heading text-text-primary">{t("insights.stressTitle")}</h2>
        <p className="mt-0.5 text-caption text-text-subtle">
          {result.measured
            ? t("insights.stressMeasured", { beta: result.altBeta.toFixed(2) })
            : t("insights.stressAssumed", { beta: result.altBeta.toFixed(2) })}
        </p>
      </div>
      <div
        role="radiogroup"
        aria-label={t("insights.stressDropLabel")}
        className="grid grid-cols-3 gap-1 rounded-xl border border-border bg-bg-input p-1"
      >
        {DROPS.map((d) => (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={drop === d}
            onClick={() => setDrop(d)}
            className={cn(
              "h-9 rounded-md font-mono text-num-md transition-colors duration-[120ms] ease-out max-md:h-11",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-inset",
              drop === d ? "bg-accent font-medium text-accent-ink" : "text-text-tertiary hover:bg-bg-hover"
            )}
          >
            −{d}%
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="font-mono text-num-xl tabular text-text-primary">{mask(formatUsd(result.after))}</span>
        <span className="font-mono text-num-sm tabular text-status-negative">
          {mask(formatSignedUsd(-result.loss))} · {formatPercent(-lossPct, { digits: 1, signed: true })}
        </span>
      </div>
      <div className="flex h-2 overflow-hidden rounded-full bg-bg-hover" aria-hidden="true">
        <div className="h-full bg-status-negative" style={{ width: `${btcShare}%` }} />
        <div className="h-full bg-status-negative/50" style={{ width: `${altShare}%` }} />
      </div>
      <dl className="grid grid-cols-2 gap-2 text-caption">
        <div>
          <dt className="text-text-subtle">{t("insights.fromBtc")}</dt>
          <dd className="font-mono text-num-sm tabular text-text-secondary">{mask(formatSignedUsd(-result.fromBtc))}</dd>
        </div>
        <div className="text-right">
          <dt className="text-text-subtle">{t("insights.fromAlts")}</dt>
          <dd className="font-mono text-num-sm tabular text-text-secondary">{mask(formatSignedUsd(-result.fromAlts))}</dd>
        </div>
      </dl>
    </Card>
  );
}
