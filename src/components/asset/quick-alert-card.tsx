"use client";

import { useState } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useTranslation } from "@/hooks/use-translation";
import { useVaultStore } from "@/lib/store";
import { parseAlertRules, serializeAlertRules, type PriceTargetRule } from "@/lib/alert-rules";
import { cn, formatUsdPrice } from "@/lib/utils";

/** Set a price alert for this asset without leaving the page. */
export function QuickAlertCard({
  symbol,
  currentPrice,
  avgCost,
}: {
  symbol: string;
  currentPrice: number;
  avgCost: number;
}) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const rulesJson = useVaultStore((s) => s.vault.settings.alertRules);
  const existing = parseAlertRules(rulesJson).filter(
    (r): r is PriceTargetRule => r.type === "price-target" && r.asset.toUpperCase() === symbol.toUpperCase()
  );
  const [direction, setDirection] = useState<"below" | "above">("below");
  const [price, setPrice] = useState("");
  const [note, setNote] = useState("");
  const parsed = Number(price);
  const valid = Number.isFinite(parsed) && parsed > 0;

  const preset = (value: number) => setPrice(String(Number(value.toPrecision(6))));

  const save = () => {
    if (!valid) return;
    const rule: PriceTargetRule = {
      id: crypto.randomUUID(),
      type: "price-target",
      enabled: true,
      asset: symbol.toUpperCase(),
      direction,
      price: parsed,
      ...(note.trim() ? { note: note.trim().slice(0, 140) } : {}),
    };
    useVaultStore.getState().updateVault((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        alertRules: serializeAlertRules([...parseAlertRules(prev.settings.alertRules), rule]),
      },
    }));
    setPrice("");
    setNote("");
    toast(t("asset.alertSaved"), "success");
  };

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-heading text-text-primary">{t("asset.quickAlert")}</h2>
        {existing.length > 0 ? (
          <Link href="/settings#alert-rules" className="text-caption font-medium text-accent hover:underline">
            {t("asset.alertsActive", { count: existing.length })}
          </Link>
        ) : null}
      </div>
      <div role="radiogroup" aria-label={t("alertRules.direction")} className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-bg-input p-1">
        {(["below", "above"] as const).map((d) => (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={direction === d}
            onClick={() => setDirection(d)}
            className={cn(
              "h-9 rounded-md text-body font-medium transition-colors duration-[120ms] ease-out max-md:h-11",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-inset",
              direction === d ? "bg-bg-muted text-text-primary" : "text-text-subtle hover:bg-bg-hover"
            )}
          >
            {d === "below" ? t("alertRules.directionBelow") : t("alertRules.directionAbove")}
          </button>
        ))}
      </div>
      <FormField label={t("alertRules.targetPrice")} htmlFor="quick-alert-price">
        <Input
          id="quick-alert-price"
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ""))}
          placeholder={currentPrice > 0 ? formatUsdPrice(currentPrice).replace(/[^\d.]/g, "") : ""}
          className="font-mono tabular"
        />
      </FormField>
      {currentPrice > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {(direction === "below" ? [-5, -10, -20] : [5, 10, 20]).map((pct) => (
            <button
              key={pct}
              type="button"
              onClick={() => preset(currentPrice * (1 + pct / 100))}
              className="h-8 rounded-full border border-border bg-bg-card px-3 font-mono text-num-sm text-text-tertiary hover:bg-bg-hover max-md:h-10"
            >
              {pct > 0 ? "+" : ""}
              {pct}%
            </button>
          ))}
          {avgCost > 0 ? (
            <button
              type="button"
              onClick={() => preset(avgCost)}
              className="h-8 rounded-full border border-border bg-bg-card px-3 text-caption text-text-tertiary hover:bg-bg-hover max-md:h-10"
            >
              {t("asset.atAvgCost")}
            </button>
          ) : null}
        </div>
      ) : null}
      <FormField label={t("alertRules.note")} htmlFor="quick-alert-note">
        <Input id="quick-alert-note" value={note} maxLength={140} onChange={(e) => setNote(e.target.value)} placeholder={t("asset.alertNotePlaceholder")} />
      </FormField>
      <Button onClick={save} disabled={!valid}>
        {t("asset.saveAlert")}
      </Button>
    </Card>
  );
}
