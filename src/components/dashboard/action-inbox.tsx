"use client";

import Link from "next/link";
import { Scale, X } from "lucide-react";
import { ActionBlock } from "@/components/ui/action-block";
import { buttonVariants } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status-pill";
import { useTranslation } from "@/hooks/use-translation";
import { usePrivacy } from "@/hooks/use-privacy";
import { formatPercent, formatPoints, formatUsd } from "@/lib/utils";
import type { ActiveAlert, AlertMessage, AlertSeverity } from "@/lib/alert-rules";
import type { DashboardAlert, DashboardAlertSeverity } from "@/hooks/use-dashboard-alerts";
import type { TranslationKeys } from "@/i18n";

type Severity = "high" | "medium" | "low";

interface InboxRow {
  id: string;
  severity: Severity;
  /** The pill: what kind of signal this is, never how good or bad. */
  kind: string;
  kindTone: "warning" | "caution" | "info";
  lines: string[];
  hint?: string;
  onDismiss?: () => void;
}

const RANK: Record<Severity, number> = { high: 3, medium: 2, low: 1 };
const RULE_SEVERITY: Record<AlertSeverity, Severity> = {
  critical: "high",
  warning: "medium",
  info: "low",
};
const MAX_ROWS = 8;

interface ActionInboxProps {
  ruleAlerts: ActiveAlert[];
  onDismissRule: (id: string) => void;
  portfolioAlerts: DashboardAlert[];
  concentrationLimit: number;
}

/**
 * Everything the dashboard wants the person to act on, in one ranked list:
 * drift from target, concentration, and the user's own alert rules. These
 * used to be two blocks with two visual languages, and a token over both
 * limits showed one figure with no word for which limit it was.
 */
export function ActionInbox({
  ruleAlerts,
  onDismissRule,
  portfolioAlerts,
  concentrationLimit,
}: ActionInboxProps) {
  const { t } = useTranslation();
  const { mask } = usePrivacy();

  const message = (msg: AlertMessage) => {
    const params = { ...msg.params };
    if (params.phase) params.phase = t(`marketSignal.phase.${params.phase}` as TranslationKeys);
    return t(msg.key as TranslationKeys, params);
  };

  // One row per token, carrying every limit it crossed.
  const byToken = new Map<string, { severity: DashboardAlertSeverity; drift?: DashboardAlert; conc?: DashboardAlert }>();
  for (const alert of portfolioAlerts) {
    const key = alert.tokenSymbol.toUpperCase();
    const entry = byToken.get(key) ?? { severity: alert.severity };
    if (RANK[alert.severity] > RANK[entry.severity]) entry.severity = alert.severity;
    if (alert.type === "deviation") entry.drift = alert;
    else entry.conc = alert;
    byToken.set(key, entry);
  }

  const rows: InboxRow[] = [];
  for (const [key, entry] of byToken) {
    const lines: string[] = [];
    const { drift, conc } = entry;
    if (drift && drift.currentPercent !== undefined && drift.targetPercent !== undefined) {
      lines.push(
        t(drift.deviation > 0 ? "dashboard.driftOver" : "dashboard.driftUnder", {
          symbol: drift.tokenSymbol,
          points: formatPoints(Math.abs(drift.deviation), 1, false),
          current: formatPercent(drift.currentPercent, { digits: 1 }),
          target: formatPercent(drift.targetPercent, { digits: 1 }),
        })
      );
      if (drift.amountUsd && drift.amountUsd > 0 && drift.action) {
        lines.push(
          t(drift.action === "sell" ? "dashboard.tradeSell" : "dashboard.tradeBuy", {
            amount: mask(formatUsd(drift.amountUsd)),
          })
        );
      }
    }
    if (conc) {
      lines.push(
        t("dashboard.concentrated", {
          symbol: conc.tokenSymbol,
          percent: formatPercent(conc.deviation, { digits: 1 }),
          limit: formatPercent(concentrationLimit, { digits: 0 }),
        })
      );
    }
    if (lines.length === 0) continue;
    rows.push({
      id: `token:${key}`,
      severity: entry.severity,
      kind: drift ? t("dashboard.drift") : t("rebalance.concentrationRisk"),
      kindTone: drift ? "warning" : "caution",
      lines,
      hint: drift?.smartHint,
    });
  }

  for (const alert of ruleAlerts) {
    rows.push({
      id: `rule:${alert.id}`,
      severity: RULE_SEVERITY[alert.severity],
      kind: t(`alertRules.type.${alert.ruleType}` as TranslationKeys),
      kindTone: alert.severity === "info" ? "info" : "warning",
      lines: [message(alert.headline), message(alert.explanation)],
      hint: message(alert.suggestedAction),
      onDismiss: () => onDismissRule(alert.id),
    });
  }

  rows.sort((a, b) => RANK[b.severity] - RANK[a.severity]);

  if (rows.length === 0) {
    return (
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-bg-card px-5 py-4 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <p className="text-body text-text-secondary">{t("dashboard.inboxEmpty")}</p>
        <Link href="/rebalance" className={buttonVariants({ variant: "outline", size: "sm" })}>
          <Scale className="h-4 w-4" aria-hidden="true" />
          {t("dashboard.viewDetails")}
        </Link>
      </div>
    );
  }

  const visible = rows.slice(0, MAX_ROWS);
  const hasPortfolioRows = byToken.size > 0;

  return (
    <ActionBlock
      title={
        <span className="flex items-baseline gap-2">
          <span>{t("dashboard.inboxTitle")}</span>
          <span className="font-mono text-num-sm font-normal tabular text-text-muted">
            {t("dashboard.inboxCount", { count: rows.length })}
          </span>
        </span>
      }
      action={
        hasPortfolioRows ? (
          <Link href="/rebalance" className={buttonVariants({ size: "sm" })}>
            <Scale className="h-4 w-4" aria-hidden="true" />
            {t("dashboard.openPlan")}
          </Link>
        ) : null
      }
    >
      <ul className="space-y-2">
        {visible.map((row) => (
          <li
            key={row.id}
            className="flex items-start gap-3 rounded-lg bg-bg-input px-3.5 py-3"
          >
            <div className="flex min-w-0 grow flex-col gap-1.5 sm:flex-row sm:gap-3">
            <StatusPill tone={row.kindTone} className="mt-0.5 shrink-0 self-start">
              {row.kind}
            </StatusPill>
            <div className="min-w-0 grow space-y-0.5">
              <p className="text-body text-text-primary">{row.lines[0]}</p>
              {row.lines.slice(1).map((line) => (
                <p key={line} className="text-body text-text-secondary">
                  {line}
                </p>
              ))}
              {row.hint ? <p className="text-caption text-text-muted">{row.hint}</p> : null}
            </div>
            </div>
            {row.onDismiss ? (
              <button
                type="button"
                onClick={row.onDismiss}
                className="-mr-1 shrink-0 rounded-md p-1 text-text-muted transition-colors duration-[120ms] ease-out hover:bg-bg-hover hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring max-md:min-h-control-lg max-md:min-w-control-lg"
                aria-label={t("alertRules.dismiss")}
              >
                <X className="mx-auto h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {rows.length > MAX_ROWS ? (
        <p className="px-2 pt-2 text-caption text-text-muted">
          {t("common.more", { count: String(rows.length - MAX_ROWS) })}
        </p>
      ) : null}
    </ActionBlock>
  );
}
