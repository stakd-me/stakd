"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Plus, Search, Settings } from "lucide-react";
import { useLogout } from "@/hooks/use-logout";
import { usePortfolio } from "@/hooks/use-portfolio";
import { useNow } from "@/hooks/use-now";
import { useTranslation } from "@/hooks/use-translation";
import { useRebalanceAlertCount } from "@/hooks/use-rebalance-alert-count";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { LanguageToggle } from "@/components/layout/language-toggle";
import { PrivacyToggle } from "@/components/layout/privacy-toggle";
import { PRIMARY_NAV_ITEMS } from "@/components/layout/nav-items";
import { useCommandPalette } from "@/components/layout/command-palette";
import { buttonVariants } from "@/components/ui/button";
import { isNavigationPathActive } from "@/lib/navigation";
import { iconButtonClass } from "@/lib/control-styles";
import { cn } from "@/lib/utils";

const FRESH_MS = 2 * 60 * 1000;
const STALE_MS = 15 * 60 * 1000;

function formatAge(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  return `${Math.round(minutes / 60)}h`;
}

function BrandMark() {
  return <span className="h-7 w-7 shrink-0 rounded-lg bg-accent" aria-hidden="true" />;
}

/**
 * The one bar at the top of every screen: where you are (the pill nav on
 * desktop), how fresh the prices are, search with ⌘K, and the one action
 * the whole app is about — logging a trade.
 */
export function AppBar() {
  const pathname = usePathname();
  const { t } = useTranslation();
  const { lastPriceUpdate } = usePortfolio();
  const alertCount = useRebalanceAlertCount();
  const openPalette = useCommandPalette((s) => s.open);
  const now = useNow(15_000);
  const handleLogout = useLogout();

  const age = lastPriceUpdate ? now - new Date(lastPriceUpdate).getTime() : null;
  const dotClass =
    age === null
      ? "bg-text-dim"
      : age < FRESH_MS
        ? "bg-status-positive"
        : age < STALE_MS
          ? "bg-status-warning"
          : "bg-status-negative";

  const settingsActive = isNavigationPathActive(pathname, "/settings");

  return (
    <header className="sticky top-0 z-30 border-b border-border-faint bg-bg-page/90 backdrop-blur supports-[backdrop-filter]:bg-bg-page/75">
      <div className="mx-auto flex h-16 w-full max-w-content items-center gap-3 px-4 md:px-7">
        <Link
          href="/dashboard"
          className="flex shrink-0 items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
        >
          <BrandMark />
          <span className="text-heading text-text-primary max-sm:sr-only">{t("nav.title")}</span>
        </Link>

        <nav
          aria-label={t("nav.title")}
          className="ml-3 hidden items-center gap-1 rounded-xl border border-border bg-bg-card p-1 md:flex"
        >
          {PRIMARY_NAV_ITEMS.map(({ href, labelKey }) => {
            const active = isNavigationPathActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-9 items-center gap-1.5 rounded-md px-3.5 text-body transition-colors duration-[120ms] ease-out",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-inset",
                  active
                    ? "bg-bg-muted font-semibold text-text-primary"
                    : "font-medium text-text-muted hover:bg-bg-hover hover:text-text-primary"
                )}
              >
                {t(labelKey)}
                {href === "/rebalance" && alertCount > 0 ? (
                  <>
                    <span
                      aria-hidden="true"
                      className="rounded-full bg-status-warning px-1.5 font-mono text-[11px] font-medium leading-4 text-bg-page"
                    >
                      {alertCount}
                    </span>
                    <span className="sr-only">{t("nav.alertCount", { count: alertCount })}</span>
                  </>
                ) : null}
              </Link>
            );
          })}
        </nav>

        <span className="grow" />

        <button
          type="button"
          onClick={openPalette}
          aria-label={t("command.open")}
          className={cn(
            "hidden h-control-md min-w-[220px] items-center gap-2.5 rounded-md border border-border bg-bg-card px-3 text-left text-body text-text-subtle lg:flex",
            "transition-colors duration-[120ms] ease-out hover:bg-bg-hover hover:text-text-secondary",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg-page"
          )}
        >
          <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="grow">{t("command.placeholderShort")}</span>
          <kbd className="rounded-sm bg-bg-hover px-1.5 font-mono text-[11px] text-text-tertiary">⌘K</kbd>
        </button>
        <button
          type="button"
          onClick={openPalette}
          aria-label={t("command.open")}
          className={cn(iconButtonClass, "lg:hidden")}
        >
          <Search className="h-4 w-4" aria-hidden="true" />
        </button>

        <span
          className="hidden items-center gap-1.5 xl:inline-flex"
          title={t("nav.priceAge")}
        >
          <span className={cn("h-2 w-2 rounded-full", dotClass)} aria-hidden="true" />
          <span className="font-mono text-num-sm text-text-subtle">
            {age === null ? t("common.noData") : formatAge(age)}
          </span>
        </span>

        <PrivacyToggle />
        <span className="flex items-center gap-3">
          <LanguageToggle />
          <ThemeToggle />
        </span>
        <Link
          href="/settings"
          aria-label={t("nav.settings")}
          aria-current={settingsActive ? "page" : undefined}
          title={t("nav.settings")}
          className={cn(iconButtonClass, settingsActive && "border-accent text-accent")}
        >
          <Settings className="h-4 w-4" aria-hidden="true" />
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          aria-label={t("common.logout")}
          title={t("common.logout")}
          className={cn(iconButtonClass, "max-sm:hidden")}
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
        </button>
        <Link
          href="/portfolio/add"
          className={cn(buttonVariants({ variant: "accent" }), "hidden md:inline-flex")}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t("nav.logTrade")}
        </Link>
      </div>
    </header>
  );
}
