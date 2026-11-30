"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChartNoAxesCombined, Clock3, Table2 } from "lucide-react";
import { useTranslation } from "@/hooks/use-translation";
import { cn } from "@/lib/utils";

const items = [
  {
    href: "/analytics",
    labelKey: "reports.tabSummary" as const,
    icon: ChartNoAxesCombined,
  },
  {
    href: "/analytics/history",
    labelKey: "history.title" as const,
    icon: Clock3,
  },
  {
    href: "/analytics/allocation",
    labelKey: "allocationHistory.title" as const,
    icon: Table2,
  },
];

export function AnalyticsNavigation() {
  const pathname = usePathname();
  const { t } = useTranslation();

  return (
    <nav aria-label={t("nav.analytics")} className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl border border-border bg-bg-input p-1">
      {items.map(({ href, labelKey, icon: Icon }) => {
        const active =
          href === "/analytics" ? pathname === href : pathname.startsWith(href);

        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-9 shrink-0 items-center gap-2 rounded-md px-3.5 text-body font-medium max-md:h-11",
              "transition-colors duration-[120ms] ease-out",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-inset",
              active
                ? "bg-bg-muted text-text-primary"
                : "text-text-muted hover:bg-bg-hover hover:text-text-primary"
            )}
          >
            <Icon className="h-4 w-4" />
            {t(labelKey)}
          </Link>
        );
      })}
    </nav>
  );
}
