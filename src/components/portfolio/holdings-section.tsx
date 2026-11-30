"use client";

import { Fragment, type ReactNode } from "react";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useTranslation } from "@/hooks/use-translation";
import { cn, formatCrypto, formatPercent, formatSignedUsd, formatUsd, formatUsdPrice } from "@/lib/utils";
import { Copy, Minus, Package, Pencil, Plus } from "lucide-react";
import { PriceFlash } from "@/components/ui/price-flash";
import type { BreakdownItem } from "@/components/portfolio/types";
import { usePrivacy } from "@/hooks/use-privacy";
import { assetHref } from "@/lib/services/asset-detail";

type HoldingActionType = "buy" | "sell";

interface HoldingsSectionProps {
  breakdown: BreakdownItem[];
  filteredBreakdown: BreakdownItem[];
  expandedHoldingKey: string | null;
  txType: string;
  getHoldingKey: (item: { symbol: string; coingeckoId: string | null }) => string;
  getHeldDurationBadge: (firstBuyDate: string | null) => ReactNode;
  renderHoldingInlineForm: (item: BreakdownItem) => ReactNode;
  onOpenInlineForm: (item: BreakdownItem, type: HoldingActionType) => void;
  onCloseInlineForm: () => void;
  onRepeatLast: (item: BreakdownItem) => void;
  onEditHolding: (item: BreakdownItem) => void;
  onOpenManualSection: () => void;
}

function Change24hBadge({ value }: { value: number | null }) {
  if (value === null) return null;
  return (
    <span
      className={cn(
        "text-caption",
        value > 0 ? "text-status-positive" : value < 0 ? "text-status-negative" : "text-text-muted"
      )}
    >
      {formatPercent(value, { digits: 1, signed: true })}
    </span>
  );
}

export function HoldingsSection({
  breakdown,
  filteredBreakdown,
  expandedHoldingKey,
  txType,
  getHoldingKey,
  getHeldDurationBadge,
  renderHoldingInlineForm,
  onOpenInlineForm,
  onCloseInlineForm,
  onRepeatLast,
  onEditHolding,
  onOpenManualSection,
}: HoldingsSectionProps) {
  const { mask } = usePrivacy();
  const { t } = useTranslation();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("portfolio.holdings")}</CardTitle>
      </CardHeader>
      <CardContent>
        {breakdown.length === 0 ? (
          <div className="space-y-4 py-6 text-center">
            <p className="text-text-muted">{t("portfolio.noHoldings")}</p>
            <div className="flex flex-wrap justify-center gap-2">
              <Link href="/portfolio/add" className={buttonVariants({ size: "sm" })}>
                <Plus className="mr-2 h-4 w-4" />
                {t("portfolio.addTransaction")}
              </Link>
              <Button size="sm" variant="outline" onClick={onOpenManualSection}>
                <Package className="mr-2 h-4 w-4" />
                {t("portfolio.quickAddHoldings")}
              </Button>
            </div>
          </div>
        ) : filteredBreakdown.length === 0 ? (
          <p className="py-6 text-center text-text-muted">
            {t("portfolio.noMatch")}
          </p>
        ) : (
          <>
            {/* ── Mobile cards ── */}
            <div className="space-y-3 md:hidden">
              {filteredBreakdown.map((item) => {
                const holdingKey = getHoldingKey(item);
                const isExpanded = expandedHoldingKey === holdingKey;

                return (
                  <div
                    key={holdingKey}
                    className="border border-border-subtle bg-bg-card p-4"
                  >
                    {/* Header: token + holdings value */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-body font-semibold text-text-primary">
                          <Link href={assetHref(item.symbol, item.coingeckoId)} className="hover:text-accent hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring">
                            {item.symbol}
                          </Link>
                        </p>
                        <p className="truncate text-caption text-text-muted">
                          {item.tokenName}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-num-md tabular text-text-primary">
                          <PriceFlash value={item.value}>{mask(formatUsd(item.value))}</PriceFlash>
                        </p>
                        <p className="font-mono text-num-sm tabular text-text-muted">
                          {mask(formatCrypto(item.quantity))} · {formatPercent(item.percent, { digits: 1 })}
                        </p>
                      </div>
                    </div>

                    {/* Details grid */}
                    <div className="mt-4 grid grid-cols-2 gap-3 font-mono text-num-sm tabular">
                      <div>
                        <p className="text-meta uppercase text-text-muted">{t("portfolio.price")}</p>
                        <p className="text-text-primary">
                          <PriceFlash value={item.currentPrice}>{formatUsdPrice(item.currentPrice)}</PriceFlash>
                          <span className="ml-1"><Change24hBadge value={item.change24h} /></span>
                        </p>
                      </div>
                      <div>
                        <p className="text-meta uppercase text-text-muted">{t("portfolio.avgCost")}</p>
                        <p className="text-text-primary">
                          {formatUsdPrice(item.avgCost)}
                        </p>
                      </div>
                      <div>
                        <p className="text-meta uppercase text-text-muted">
                          {t("portfolio.unrealizedPL")}
                        </p>
                        <p
                          className={cn(
                            item.unrealizedPL > 0
                              ? "text-status-positive"
                              : item.unrealizedPL < 0
                                ? "text-status-negative"
                                : "text-text-secondary"
                          )}
                        >
                          {mask(formatSignedUsd(item.unrealizedPL))}
                          <span className="ml-1 text-caption">
                            {formatPercent(item.unrealizedPLPercent, { digits: 1, signed: true })}
                          </span>
                        </p>
                      </div>
                      <div>
                        <p className="text-meta uppercase text-text-muted">
                          {t("portfolio.realizedPL")}
                        </p>
                        <p
                          className={cn(
                            item.realizedPL > 0
                              ? "text-status-positive"
                              : item.realizedPL < 0
                                ? "text-status-negative"
                                : "text-text-secondary"
                          )}
                        >
                          {mask(formatSignedUsd(item.realizedPL))}
                        </p>
                      </div>
                      <div>
                        <p className="text-meta uppercase text-text-muted">{t("portfolio.fees")}</p>
                        <p className="text-text-primary">
                          {item.totalFees > 0 ? mask(formatUsd(item.totalFees)) : "-"}
                        </p>
                      </div>
                      <div>
                        <p className="text-meta uppercase text-text-muted">{t("portfolio.held")}</p>
                        <div className="pt-1">{getHeldDurationBadge(item.firstBuyDate)}</div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          isExpanded && txType === "buy"
                            ? onCloseInlineForm()
                            : onOpenInlineForm(item, "buy")
                        }
                      >
                        <Plus className="mr-2 h-4 w-4" />
                        {t("portfolio.addBuy")}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          isExpanded && txType === "sell"
                            ? onCloseInlineForm()
                            : onOpenInlineForm(item, "sell")
                        }
                      >
                        <Minus className="mr-2 h-4 w-4" />
                        {t("portfolio.addSell")}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onRepeatLast(item)}
                      >
                        <Copy className="mr-2 h-4 w-4" />
                        {t("portfolio.repeatLast")}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-text-muted hover:text-text-primary"
                        onClick={() => onEditHolding(item)}
                      >
                        <Pencil className="mr-2 h-4 w-4" />
                        {t("portfolio.editHolding")}
                      </Button>
                    </div>

                    {isExpanded ? (
                      <div className="mt-4 border-t border-border-subtle pt-4">
                        {renderHoldingInlineForm(item)}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>

            {/* ── Desktop table ── */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-body">
                <caption className="sr-only">{t("portfolio.holdings")}</caption>
                <thead>
                  <tr className="border-b border-border text-text-muted">
                    <th scope="col" className="pb-2 pr-4 font-mono text-meta font-normal uppercase">
                      {t("portfolio.token")}
                    </th>
                    <th scope="col" className="pb-2 pr-4 text-right font-mono text-meta font-normal uppercase">
                      {t("portfolio.price")}
                    </th>
                    <th scope="col" className="pb-2 pr-4 text-right font-mono text-meta font-normal uppercase">
                      {t("portfolio.holdings")}
                    </th>
                    <th scope="col" className="pb-2 pr-4 text-right font-mono text-meta font-normal uppercase">
                      {t("portfolio.avgCost")}
                    </th>
                    <th scope="col" className="pb-2 pr-4 text-right font-mono text-meta font-normal uppercase">
                      {t("portfolio.unrealizedPL")}
                    </th>
                    <th scope="col" className="pb-2 pr-4 text-right font-mono text-meta font-normal uppercase">
                      {t("portfolio.realizedPL")}
                    </th>
                    <th scope="col" className="pb-2 pr-4 text-right font-mono text-meta font-normal uppercase">
                      {t("portfolio.fees")}
                    </th>
                    <th scope="col" className="pb-2 pr-4 text-center font-mono text-meta font-normal uppercase">
                      {t("portfolio.held")}
                    </th>
                    <th scope="col" className="pb-2 text-center font-mono text-meta font-normal uppercase">
                      {t("portfolio.actions")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-faint">
                  {filteredBreakdown.map((item) => {
                    const holdingKey = getHoldingKey(item);
                    const isExpanded = expandedHoldingKey === holdingKey;

                    return (
                      <Fragment key={holdingKey}>
                        <tr className="font-mono tabular text-text-secondary">
                          <th scope="row" className="py-2.5 pr-4 text-left font-sans text-body font-semibold text-text-primary">
                            <Link href={assetHref(item.symbol, item.coingeckoId)} className="hover:text-accent hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring">
                              {item.symbol}
                            </Link>
                          </th>
                          {/* Price + 24h change */}
                          <td className="py-3 pr-4 text-right">
                            <PriceFlash value={item.currentPrice}>{formatUsdPrice(item.currentPrice)}</PriceFlash>
                            <div><Change24hBadge value={item.change24h} /></div>
                          </td>
                          {/* Holdings: value + amount + allocation */}
                          <td className="py-3 pr-4 text-right">
                            <div className="text-text-primary">
                              <PriceFlash value={item.value}>{mask(formatUsd(item.value))}</PriceFlash>
                            </div>
                            <div className="text-num-sm text-text-muted">
                              {mask(formatCrypto(item.quantity))} · {formatPercent(item.percent, { digits: 1 })}
                            </div>
                          </td>
                          <td className="py-3 pr-4 text-right">
                            {formatUsdPrice(item.avgCost)}
                          </td>
                          <td
                            className={cn(
                              "py-3 pr-4 text-right",
                              item.unrealizedPL > 0
                                ? "text-status-positive"
                                : item.unrealizedPL < 0
                                  ? "text-status-negative"
                                  : "text-text-secondary"
                            )}
                          >
                            {mask(formatSignedUsd(item.unrealizedPL))}
                            <span className="ml-1 text-caption">
                              {formatPercent(item.unrealizedPLPercent, { digits: 1, signed: true })}
                            </span>
                          </td>
                          <td
                            className={cn(
                              "py-3 pr-4 text-right",
                              item.realizedPL > 0
                                ? "text-status-positive"
                                : item.realizedPL < 0
                                  ? "text-status-negative"
                                  : "text-text-secondary"
                            )}
                          >
                            {mask(formatSignedUsd(item.realizedPL))}
                          </td>
                          <td className="py-3 pr-4 text-right">
                            {item.totalFees > 0 ? mask(formatUsd(item.totalFees)) : "-"}
                          </td>
                          <td className="py-3 pr-4 text-center">
                            {getHeldDurationBadge(item.firstBuyDate)}
                          </td>
                          <td className="py-3 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() =>
                                  isExpanded && txType === "buy"
                                    ? onCloseInlineForm()
                                    : onOpenInlineForm(item, "buy")
                                }
                                title={t("portfolio.addBuy")}
                                aria-label={`${t("portfolio.addBuy")} ${item.symbol}`}
                              >
                                <Plus className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() =>
                                  isExpanded && txType === "sell"
                                    ? onCloseInlineForm()
                                    : onOpenInlineForm(item, "sell")
                                }
                                title={t("portfolio.addSell")}
                                aria-label={`${t("portfolio.addSell")} ${item.symbol}`}
                              >
                                <Minus className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-text-muted hover:text-text-primary"
                                onClick={() => onRepeatLast(item)}
                                title={t("portfolio.repeatLast")}
                                aria-label={`${t("portfolio.repeatLast")} ${item.symbol}`}
                              >
                                <Copy className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-text-muted hover:text-text-primary"
                                onClick={() => onEditHolding(item)}
                                title={t("portfolio.editHolding")}
                                aria-label={`${t("portfolio.editHolding")} ${item.symbol}`}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                            </div>
                          </td>
                        </tr>

                        {isExpanded ? (
                          <tr className="bg-bg-card">
                            <td colSpan={9} className="px-4 py-4">
                              {renderHoldingInlineForm(item)}
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
