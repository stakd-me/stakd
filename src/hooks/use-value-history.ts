"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api-client";
import { useVaultStore } from "@/lib/store";
import { buildStablecoinSymbolSet } from "@/lib/constants/stablecoins";
import {
  historyPriceIds,
  reconstructValueHistory,
  type ValueHistoryPoint,
} from "@/lib/services/value-history";
import { BTC_ID } from "@/lib/services/insights";

interface DailyResponse {
  closes: Record<string, [string, number][]>;
}

export interface ValueHistory {
  points: ValueHistoryPoint[];
  /** "rebuilt" from the log and daily closes, or "snapshots" while those load or if they fail. */
  source: "rebuilt" | "snapshots";
  unpriced: string[];
  isLoading: boolean;
  /** Daily closes per CoinGecko id, BTC always included (for the benchmark and betas). */
  closes: Record<string, [string, number][]>;
}

const EMPTY_CLOSES: Record<string, [string, number][]> = {};

/**
 * Daily portfolio value, rebuilt from the transaction log so there are no
 * gaps on days the app was closed. Falls back to the recorded snapshots
 * (`snapshotHistory`, from usePortfolio) until the closes arrive.
 */
export function useValueHistory(
  snapshotHistory: ValueHistoryPoint[],
  currentTotal: number
): ValueHistory {
  const vault = useVaultStore((s) => s.vault);
  const stablecoins = useMemo(
    () => buildStablecoinSymbolSet(vault.tokenCategories),
    [vault.tokenCategories]
  );
  const ids = useMemo(
    () => historyPriceIds(vault.transactions, vault.manualEntries, stablecoins),
    [vault.transactions, vault.manualEntries, stablecoins]
  );

  // BTC is always fetched: the benchmark line and the betas are measured against it.
  const fetchIds = useMemo(() => (ids.includes(BTC_ID) ? ids : [...ids, BTC_ID]), [ids]);
  const hasLog = vault.transactions.length > 0 || vault.manualEntries.length > 0;

  const query = useQuery<DailyResponse["closes"]>({
    queryKey: ["prices-daily", fetchIds.join(",")],
    enabled: hasLog,
    staleTime: 60 * 60 * 1000,
    gcTime: 6 * 60 * 60 * 1000,
    retry: 1,
    // A coin the server could not fetch (CoinGecko 429) comes back empty and
    // uncached; ask again shortly rather than waiting out staleTime.
    refetchInterval: (query) =>
      query.state.data && Object.values(query.state.data).some((closes) => closes.length === 0)
        ? 2 * 60 * 1000
        : false,
    queryFn: async () => {
      const res = await apiFetch(`/api/prices/daily?ids=${encodeURIComponent(fetchIds.join(","))}`);
      if (!res.ok) throw new Error("Failed to fetch daily prices");
      const data: DailyResponse = await res.json();
      return data.closes ?? {};
    },
  });

  const closes = query.data;
  // Stablecoin-only portfolios need no closes at all.
  const ready = hasLog && (ids.length === 0 || closes !== undefined);

  const rebuilt = useMemo(() => {
    if (!ready) return null;
    return reconstructValueHistory({
      transactions: vault.transactions,
      manualEntries: vault.manualEntries,
      stablecoinSymbols: stablecoins,
      closes: closes ?? {},
      today: new Date().toISOString().slice(0, 10),
      currentTotal: currentTotal > 0 ? currentTotal : undefined,
    });
  }, [ready, vault.transactions, vault.manualEntries, stablecoins, closes, currentTotal]);

  if (rebuilt && rebuilt.points.length > 0) {
    return {
      points: rebuilt.points,
      source: "rebuilt",
      unpriced: rebuilt.unpriced,
      isLoading: false,
      closes: closes ?? EMPTY_CLOSES,
    };
  }
  return {
    points: snapshotHistory,
    source: "snapshots",
    unpriced: [],
    isLoading: hasLog && ids.length > 0 && query.isLoading,
    closes: closes ?? EMPTY_CLOSES,
  };
}
