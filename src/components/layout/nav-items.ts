import {
  ChartNoAxesCombined,
  Coins,
  LayoutDashboard,
  Scale,
  Settings,
  type LucideIcon,
} from "lucide-react";
import type { TranslationKeys } from "@/i18n";

export interface NavItem {
  href: string;
  labelKey: TranslationKeys;
  icon: LucideIcon;
}

/** One definition, read by the top bar, the phone tab bar and the command palette. */
export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", labelKey: "nav.dashboard", icon: LayoutDashboard },
  { href: "/portfolio", labelKey: "nav.portfolio", icon: Coins },
  { href: "/rebalance", labelKey: "nav.rebalance", icon: Scale },
  { href: "/analytics", labelKey: "nav.analytics", icon: ChartNoAxesCombined },
  { href: "/settings", labelKey: "nav.settings", icon: Settings },
];

/** The destinations in the top bar's pill nav and the phone tab bar; Settings sits behind its own icon. */
export const PRIMARY_NAV_ITEMS: NavItem[] = NAV_ITEMS.filter((item) => item.href !== "/settings");
