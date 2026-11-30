"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { create } from "zustand";
import { ArrowDownRight, ArrowUpRight, BookOpen, Eye, Moon, Plus, Search } from "lucide-react";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import { usePortfolio } from "@/hooks/use-portfolio";
import { usePrivacy } from "@/hooks/use-privacy";
import { useTranslation } from "@/hooks/use-translation";
import { NAV_ITEMS } from "@/components/layout/nav-items";
import { assetHref } from "@/lib/services/asset-detail";
import { cn, formatUsd } from "@/lib/utils";

interface CommandPaletteState {
  isOpen: boolean;
  open: () => void;
  close: () => void;
  toggle: () => void;
}

export const useCommandPalette = create<CommandPaletteState>((set) => ({
  isOpen: false,
  open: () => set({ isOpen: true }),
  close: () => set({ isOpen: false }),
  toggle: () => set((s) => ({ isOpen: !s.isOpen })),
}));

interface Command {
  id: string;
  group: "actions" | "holdings" | "pages";
  label: string;
  /** Extra words the filter matches but the row does not show. */
  keywords?: string;
  hint?: ReactNode;
  icon: ReactNode;
  run: () => void;
}

export function tradeHref(
  type: "buy" | "sell",
  holding: { symbol: string; tokenName: string; coingeckoId: string | null; currentPrice?: number }
): string {
  const params = new URLSearchParams({ type, symbol: holding.symbol, name: holding.tokenName });
  if (holding.coingeckoId) params.set("id", holding.coingeckoId);
  if (holding.currentPrice && holding.currentPrice > 0) params.set("price", String(holding.currentPrice));
  return `/portfolio/add?${params.toString()}`;
}

/** ⌘K / Ctrl+K anywhere in the app opens the palette. */
export function useCommandPaletteShortcut() {
  const toggle = useCommandPalette((s) => s.toggle);
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        toggle();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [toggle]);
}

export function CommandPalette() {
  const isOpen = useCommandPalette((s) => s.isOpen);
  useCommandPaletteShortcut();
  return isOpen ? <PaletteDialog /> : null;
}

function PaletteDialog() {
  const { t } = useTranslation();
  const router = useRouter();
  const close = useCommandPalette((s) => s.close);
  const { breakdown } = usePortfolio();
  const { mask, toggle: togglePrivacy, hidden } = usePrivacy();
  const { resolvedTheme, setTheme } = useTheme();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const panelRef = useFocusTrap<HTMLDivElement>(true, close);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();

  const commands = useMemo((): Command[] => {
    const go = (href: string) => () => {
      close();
      router.push(href);
    };
    const holdings = [...breakdown].sort((a, b) => b.value - a.value);
    const list: Command[] = [
      {
        id: "log",
        group: "actions",
        label: t("portfolio.addTransaction"),
        keywords: "add new trade buy sell",
        icon: <Plus className="h-4 w-4" aria-hidden="true" />,
        run: go("/portfolio/add"),
      },
      ...holdings.slice(0, 6).flatMap((h): Command[] => [
        {
          id: `buy-${h.holdingKey}`,
          group: "actions",
          label: t("command.logBuy", { symbol: h.symbol }),
          keywords: `${h.tokenName} buy`,
          icon: <ArrowUpRight className="h-4 w-4" aria-hidden="true" />,
          run: go(tradeHref("buy", h)),
        },
        {
          id: `sell-${h.holdingKey}`,
          group: "actions",
          label: t("command.logSell", { symbol: h.symbol }),
          keywords: `${h.tokenName} sell`,
          icon: <ArrowDownRight className="h-4 w-4" aria-hidden="true" />,
          run: go(tradeHref("sell", h)),
        },
      ]),
      {
        id: "privacy",
        group: "actions",
        label: hidden ? t("privacy.showValues") : t("privacy.hideValues"),
        keywords: "privacy hide mask",
        icon: <Eye className="h-4 w-4" aria-hidden="true" />,
        run: () => {
          togglePrivacy();
          close();
        },
      },
      {
        id: "theme",
        group: "actions",
        label: t("theme.toggle"),
        keywords: "dark light theme",
        icon: <Moon className="h-4 w-4" aria-hidden="true" />,
        run: () => {
          setTheme(resolvedTheme === "dark" ? "light" : "dark");
          close();
        },
      },
      ...holdings.map((h): Command => ({
        id: `asset-${h.holdingKey}`,
        group: "holdings",
        label: h.symbol,
        keywords: h.tokenName,
        hint: (
          <span className="font-mono text-num-sm tabular text-text-subtle">{mask(formatUsd(h.value))}</span>
        ),
        icon: (
          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-bg-muted text-[9px] font-semibold text-text-secondary">
            {h.symbol.slice(0, 1)}
          </span>
        ),
        run: go(assetHref(h.symbol, h.coingeckoId)),
      })),
      ...NAV_ITEMS.map(({ href, labelKey, icon: Icon }): Command => ({
        id: `page-${href}`,
        group: "pages",
        label: t(labelKey),
        icon: <Icon className="h-4 w-4" aria-hidden="true" />,
        run: go(href),
      })),
      {
        id: "page-guide",
        group: "pages",
        label: t("nav.guide"),
        icon: <BookOpen className="h-4 w-4" aria-hidden="true" />,
        run: go("/guide"),
      },
    ];
    return list;
  }, [breakdown, close, hidden, mask, resolvedTheme, router, setTheme, t, togglePrivacy]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    // Per-holding buy/sell rows only appear once you start typing.
    if (!q) return commands.filter((c) => !c.id.startsWith("buy-") && !c.id.startsWith("sell-"));
    return commands.filter((c) => `${c.label} ${c.keywords ?? ""}`.toLowerCase().includes(q));
  }, [commands, query]);

  const activeIndex = Math.min(active, Math.max(filtered.length - 1, 0));

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((i) => (filtered.length === 0 ? 0 : (Math.min(i, filtered.length - 1) + 1) % filtered.length));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) =>
        filtered.length === 0 ? 0 : (Math.min(i, filtered.length - 1) - 1 + filtered.length) % filtered.length
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      filtered[activeIndex]?.run();
    }
  };

  const groupLabel: Record<Command["group"], string> = {
    actions: t("command.groupActions"),
    holdings: t("command.groupHoldings"),
    pages: t("command.groupPages"),
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]">
      <div className="absolute inset-0 bg-overlay-scrim" onClick={close} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={t("command.title")}
        tabIndex={-1}
        className="relative w-full max-w-xl overflow-hidden rounded-overlay border border-border bg-bg-card shadow-overlay animate-fade-in-scale"
      >
        <div className="flex items-center gap-3 border-b border-border-subtle px-4">
          <Search className="h-4 w-4 shrink-0 text-text-subtle" aria-hidden="true" />
          <input
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={filtered[activeIndex] ? `${listId}-${filtered[activeIndex].id}` : undefined}
            aria-label={t("command.title")}
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            placeholder={t("command.placeholder")}
            className="h-14 grow bg-transparent text-body text-text-primary placeholder:text-text-dim focus:outline-none"
          />
          <kbd className="rounded-sm bg-bg-hover px-1.5 font-mono text-[11px] text-text-tertiary">Esc</kbd>
        </div>
        <ul ref={listRef} id={listId} role="listbox" aria-label={t("command.title")} className="max-h-[50vh] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <li className="px-3 py-6 text-center text-body text-text-subtle">{t("command.noResults")}</li>
          ) : (
            filtered.map((command, index) => {
              const showGroup = index === 0 || filtered[index - 1].group !== command.group;
              return (
                <li key={command.id} role="presentation">
                  {showGroup ? (
                    <div className="px-3 pb-1 pt-3 text-meta text-text-subtle first:pt-1">{groupLabel[command.group]}</div>
                  ) : null}
                  <div
                    id={`${listId}-${command.id}`}
                    role="option"
                    aria-selected={index === activeIndex}
                    data-index={index}
                    onMouseMove={() => setActive(index)}
                    onClick={command.run}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-md px-3 py-2.5 text-body",
                      index === activeIndex ? "bg-bg-hover text-text-primary" : "text-text-secondary"
                    )}
                  >
                    <span className="text-text-subtle">{command.icon}</span>
                    <span className="grow truncate">{command.label}</span>
                    {command.hint}
                  </div>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}
