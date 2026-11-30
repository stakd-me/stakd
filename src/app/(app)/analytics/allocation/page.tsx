"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Metric, MetricBand } from "@/components/ui/metric";
import { PageHeader } from "@/components/ui/page-header";
import { AnalyticsNavigation } from "@/components/analytics/analytics-navigation";
import { useTranslation } from "@/hooks/use-translation";
import { useVaultStore } from "@/lib/store";
import { cn, formatPercent } from "@/lib/utils";
import {
  ALLOCATION_HISTORY_ROWS_PER_PAGE,
  buildAllocationTrend,
  formatAllocationUpdateDate,
  getAllocationHistorySymbols,
  getAllocationPercentChange,
  getAllocationPercentMap,
  mergeWeeklyFromDaily,
  sortAllocationSnapshotsDesc,
} from "@/lib/services/allocation-history";
import { usePortfolio } from "@/hooks/use-portfolio";
import { useValueHistory } from "@/hooks/use-value-history";

const AllocationAreaChart = dynamic(
  () =>
    import("@/components/charts/allocation-area").then(
      (mod) => mod.AllocationAreaChart
    ),
  { ssr: false }
);

function formatShare(value: number | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "—";
  }
  return formatPercent(value, { digits: 2 });
}

// A share moving up or down is not money gained or lost, so it is never
// pos/neg; the change reads in points next to the share.
function getPercentChangeClass(change: number | null): string {
  return change === null || change === 0 ? "text-text-secondary" : "text-text-primary";
}

export default function AllocationHistoryPage() {
  const { t } = useTranslation();
  const recordedSnapshots = useVaultStore((state) => state.vault.allocationSnapshots);
  const { history: snapshotHistory, totals } = usePortfolio();
  const valueHistory = useValueHistory(snapshotHistory, totals.totalValue);
  const snapshots = useMemo(
    () =>
      valueHistory.source === "rebuilt"
        ? mergeWeeklyFromDaily(recordedSnapshots, valueHistory.points)
        : recordedSnapshots,
    [recordedSnapshots, valueHistory.source, valueHistory.points]
  );
  const [page, setPage] = useState(1);

  const sortedSnapshots = useMemo(
    () => sortAllocationSnapshotsDesc(snapshots),
    [snapshots]
  );
  const symbols = useMemo(
    () => getAllocationHistorySymbols(sortedSnapshots),
    [sortedSnapshots]
  );
  const totalPages = useMemo(
    () =>
      Math.max(
        1,
        Math.ceil(sortedSnapshots.length / ALLOCATION_HISTORY_ROWS_PER_PAGE)
      ),
    [sortedSnapshots.length]
  );
  const currentPage = Math.min(page, totalPages);
  const paginatedSnapshots = useMemo(() => {
    const start = (currentPage - 1) * ALLOCATION_HISTORY_ROWS_PER_PAGE;
    return sortedSnapshots
      .slice(start, start + ALLOCATION_HISTORY_ROWS_PER_PAGE)
      .map((snapshot, index) => ({
        snapshot,
        previousSnapshot: sortedSnapshots[start + index + 1] ?? null,
      }));
  }, [currentPage, sortedSnapshots]);
  const range = useMemo(() => {
    if (sortedSnapshots.length === 0) {
      return { from: 0, to: 0, total: 0 };
    }

    const from = (currentPage - 1) * ALLOCATION_HISTORY_ROWS_PER_PAGE + 1;
    const to = Math.min(
      currentPage * ALLOCATION_HISTORY_ROWS_PER_PAGE,
      sortedSnapshots.length
    );
    return { from, to, total: sortedSnapshots.length };
  }, [currentPage, sortedSnapshots.length]);

  const latestSnapshot = sortedSnapshots[0] ?? null;

  const trend = useMemo(() => buildAllocationTrend(snapshots), [snapshots]);
  const showTrendChart = trend.weeks.length >= 2;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("allocationHistory.title")}
        description={t("allocationHistory.subtitle")}
      />

      <AnalyticsNavigation />

      <MetricBand columns={3}>
        <Metric
          label={t("allocationHistory.totalUpdates")}
          value={sortedSnapshots.length}
        />
        <Metric
          label={t("allocationHistory.trackedCoins")}
          value={symbols.length}
        />
        <Metric
          label={t("allocationHistory.latestUpdate")}
          value={
            latestSnapshot ? formatAllocationUpdateDate(latestSnapshot) : "-"
          }
        />
      </MetricBand>

      {showTrendChart && (
        <Card>
          <CardHeader>
            <CardTitle className="text-label uppercase">{t("allocationHistory.chartTitle")}</CardTitle>
            <p className="text-caption text-text-muted">
              {t("allocationHistory.chartHint")}
            </p>
          </CardHeader>
          <CardContent>
            <AllocationAreaChart
              trend={trend}
              othersLabel={t("allocationHistory.others")}
            />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-label uppercase">{t("allocationHistory.tableTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          {sortedSnapshots.length === 0 ? (
            <EmptyState
              title={t("allocationHistory.emptyTitle")}
              description={t("allocationHistory.emptyDescription")}
              action={
                <Link href="/portfolio" className={buttonVariants({ variant: "outline", size: "sm" })}>
                  {t("nav.portfolio")}
                </Link>
              }
              className="py-8"
            />
          ) : (
            <>
              {/* Phones: one card per snapshot. The matrix grows a column
                  per token, so sideways scrolling is not a usable form of
                  it on a 390px screen. */}
              <ul className="md:hidden">
                {paginatedSnapshots.map(({ snapshot, previousSnapshot }) => {
                  const percentMap = getAllocationPercentMap(snapshot);
                  return (
                    <li
                      key={snapshot.id}
                      className="border-b border-border-subtle py-3 last:border-b-0"
                    >
                      <p className="font-mono text-meta uppercase text-text-muted">
                        {formatAllocationUpdateDate(snapshot)}
                      </p>
                      <div className="mt-2 grid grid-cols-3 gap-2">
                        {symbols.map((symbol) => (
                          <span key={symbol}>
                            <span className="block font-mono text-meta uppercase text-text-muted">
                              {symbol}
                            </span>
                            <span
                              className={cn(
                                "font-mono text-num-sm tabular",
                                getPercentChangeClass(
                                  getAllocationPercentChange(
                                    snapshot,
                                    previousSnapshot,
                                    symbol
                                  )
                                )
                              )}
                            >
                              {formatShare(percentMap[symbol])}
                            </span>
                          </span>
                        ))}
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div className="hidden overflow-x-auto md:block">
                <table
                  id="allocation-history-table"
                  className="w-full min-w-max text-left text-body"
                >
                  <caption className="sr-only">
                    {t("allocationHistory.tableTitle")}
                  </caption>
                  <thead>
                    <tr className="border-b border-border text-text-muted">
                      <th
                        scope="col"
                        className="sticky left-0 z-10 bg-bg-card px-0 pb-2 pr-6 font-mono text-meta font-normal uppercase"
                      >
                        {t("allocationHistory.update")}
                      </th>
                      {symbols.map((symbol) => (
                        <th
                          key={symbol}
                          scope="col"
                          className="px-4 pb-2 text-right font-mono text-meta font-normal uppercase"
                        >
                          {symbol}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedSnapshots.map(({ snapshot, previousSnapshot }) => {
                      const percentMap = getAllocationPercentMap(snapshot);

                      return (
                        <tr
                          key={snapshot.id}
                          className="border-b border-border-subtle last:border-0"
                        >
                          <td className="sticky left-0 z-10 whitespace-nowrap bg-bg-card py-2.5 pr-6 font-mono text-num-sm tabular text-text-primary">
                            {formatAllocationUpdateDate(snapshot)}
                          </td>
                          {symbols.map((symbol) => (
                            <td
                              key={symbol}
                              className={cn(
                                "whitespace-nowrap px-4 py-3 text-right font-mono",
                                getPercentChangeClass(
                                  getAllocationPercentChange(
                                    snapshot,
                                    previousSnapshot,
                                    symbol
                                  )
                                )
                              )}
                            >
                              {formatShare(percentMap[symbol])}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p
                  className="text-caption text-text-muted"
                  role="status"
                  aria-live="polite"
                >
                  {t("allocationHistory.range", {
                    from: range.from,
                    to: range.to,
                    total: range.total,
                  })}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                    disabled={currentPage <= 1}
                    aria-controls="allocation-history-table"
                    aria-label={t("portfolio.prevPage")}
                  >
                    {t("portfolio.prevPage")}
                  </Button>
                  <span
                    className="text-caption text-text-muted"
                    role="status"
                    aria-live="polite"
                  >
                    {t("portfolio.pageOf", {
                      page: currentPage,
                      total: totalPages,
                    })}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setPage((current) => Math.min(totalPages, current + 1))
                    }
                    disabled={currentPage >= totalPages}
                    aria-controls="allocation-history-table"
                    aria-label={t("portfolio.nextPage")}
                  >
                    {t("portfolio.nextPage")}
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
