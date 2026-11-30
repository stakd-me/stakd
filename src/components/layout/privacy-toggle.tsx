"use client";

import { Eye, EyeOff } from "lucide-react";
import { usePrivacy } from "@/hooks/use-privacy";
import { useTranslation } from "@/hooks/use-translation";
import { cn } from "@/lib/utils";
import { iconButtonClass } from "@/lib/control-styles";

export function PrivacyToggle() {
  const { hidden, toggle } = usePrivacy();
  const { t } = useTranslation();
  const label = hidden ? t("privacy.showValues") : t("privacy.hideValues");

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={hidden}
      aria-label={label}
      title={label}
      className={cn(iconButtonClass, hidden && "border-accent text-accent")}
    >
      {hidden ? (
        <EyeOff className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Eye className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );
}
