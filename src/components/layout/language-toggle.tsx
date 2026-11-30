"use client";

import { useState, useRef, useCallback } from "react";
import { usePreferencesStore } from "@/lib/store";
import { useTranslation } from "@/hooks/use-translation";
import { useClickOutside } from "@/hooks/use-click-outside";
import type { Locale } from "@/i18n";
import { iconButtonClass } from "@/lib/control-styles";
import { cn } from "@/lib/utils";

const LANGUAGE_OPTIONS: { code: Locale; label: string }[] = [
  { code: "en", label: "EN" },
  { code: "vi", label: "VI" },
  { code: "es", label: "ES" },
  { code: "de", label: "DE" },
];

export function LanguageToggle() {
  const { locale, setLocale } = usePreferencesStore();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useClickOutside(
    menuRef,
    useCallback(() => setOpen(false), [])
  );

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={() => setOpen((prev) => !prev)}
        type="button"
        className={cn(iconButtonClass, "font-mono text-[12px] font-medium")}
        aria-label={t("language.toggle")}
        title={t("language.toggle")}
        aria-haspopup="true"
        aria-expanded={open}
      >
        {locale.toUpperCase()}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 min-w-[72px] rounded-xl border border-border bg-bg-card p-1 shadow-overlay">
          {LANGUAGE_OPTIONS.map((option) => (
            <button
              key={option.code}
              type="button"
              className={`block w-full rounded-md px-3 py-2 text-left text-caption transition-colors hover:bg-bg-hover ${
                option.code === locale
                  ? "text-text-primary"
                  : "text-text-subtle"
              }`}
              onClick={() => {
                setLocale(option.code);
                setOpen(false);
              }}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
