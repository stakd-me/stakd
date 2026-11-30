"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { useRebalanceAlertCount } from "@/hooks/use-rebalance-alert-count";
import { useTranslation } from "@/hooks/use-translation";
import { isNavigationPathActive } from "@/lib/navigation";
import { PRIMARY_NAV_ITEMS, type NavItem } from "@/components/layout/nav-items";

/**
 * Phone navigation: a floating bar with the four destinations and, in the
 * middle, the one thing you open the app to do — log a trade.
 */
export function BottomTabs() {
  const pathname = usePathname();
  const { t } = useTranslation();
  const alertCount = useRebalanceAlertCount();

  const renderTab = ({ href, labelKey, icon: Icon }: NavItem) => {
    const active = isNavigationPathActive(pathname, href);
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "relative flex h-14 flex-col items-center justify-center gap-1 rounded-xl",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-inset",
          active ? "text-text-primary" : "text-text-subtle"
        )}
      >
        <Icon className="h-5 w-5" aria-hidden="true" />
        <span className={cn("max-w-full truncate px-1 text-[10px] leading-3", active && "font-semibold")}>
          {t(labelKey)}
        </span>
        {href === "/rebalance" && alertCount > 0 ? (
          <>
            <span
              aria-hidden="true"
              className="absolute right-2 top-1.5 rounded-full bg-status-warning px-1 font-mono text-[10px] font-medium leading-4 text-bg-page"
            >
              {alertCount}
            </span>
            <span className="sr-only">{t("nav.alertCount", { count: alertCount })}</span>
          </>
        ) : null}
      </Link>
    );
  };

  const [first, second, ...rest] = PRIMARY_NAV_ITEMS;

  return (
    <nav
      aria-label={t("nav.title")}
      className="fixed inset-x-3 z-30 grid grid-cols-5 items-center rounded-2xl border border-border bg-bg-card/95 px-1 shadow-overlay backdrop-blur md:hidden"
      style={{ bottom: "max(12px, env(safe-area-inset-bottom))" }}
    >
      {renderTab(first)}
      {renderTab(second)}
      <Link
        href="/portfolio/add"
        aria-label={t("nav.logTrade")}
        className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-accent text-accent-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg-card"
      >
        <Plus className="h-6 w-6" aria-hidden="true" />
      </Link>
      {rest.map(renderTab)}
    </nav>
  );
}
