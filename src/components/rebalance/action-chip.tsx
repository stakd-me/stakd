import { ArrowDownLeft, ArrowUpRight, Minus } from "lucide-react";
import { useTranslation } from "@/hooks/use-translation";
import { cn } from "@/lib/utils";
import type { TranslationKeys } from "@/i18n";

const ICONS = { buy: ArrowDownLeft, sell: ArrowUpRight, hold: Minus } as const;

/**
 * A rebalance action, told apart by direction glyph like a transaction
 * type. It used to be a green BUY and a red SELL pill, which read as
 * "good" and "bad" in a system where green and red mean money up and down.
 */
export function RebalanceActionChip({ action, className }: { action: "buy" | "sell" | "hold"; className?: string }) {
  const { t } = useTranslation();
  const Icon = ICONS[action];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-caption font-semibold",
        action === "hold" ? "border-border-faint text-text-muted" : "border-border-subtle text-text-primary",
        className
      )}
    >
      <Icon className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
      {t(`rebalance.action.${action}` as TranslationKeys)}
    </span>
  );
}
