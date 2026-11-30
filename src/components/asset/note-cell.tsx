"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { useTranslation } from "@/hooks/use-translation";
import { useVaultStore } from "@/lib/store";
import { controlBaseClass } from "@/lib/control-styles";
import { cn } from "@/lib/utils";

/**
 * The "why" of one trade, editable where you read it. Saves into the
 * transaction's own note field, so it travels with backups and exports.
 */
export function NoteCell({ transactionId, note }: { transactionId: string; note: string | null }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note ?? "");

  const save = () => {
    const value = draft.trim().slice(0, 280);
    useVaultStore.getState().updateVault((prev) => ({
      ...prev,
      transactions: prev.transactions.map((tx) => (tx.id === transactionId ? { ...tx, note: value || null } : tx)),
    }));
    setEditing(false);
  };

  if (editing) {
    return (
      <input
        autoFocus
        aria-label={t("asset.noteLabel")}
        value={draft}
        maxLength={280}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") save();
          if (e.key === "Escape") {
            setDraft(note ?? "");
            setEditing(false);
          }
        }}
        className={cn(controlBaseClass, "h-8 min-w-48 font-sans text-caption")}
      />
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        setDraft(note ?? "");
        setEditing(true);
      }}
      className={cn(
        "group inline-flex max-w-64 items-center gap-1.5 rounded-md px-1.5 py-1 text-left font-sans text-caption transition-colors duration-[120ms] ease-out hover:bg-bg-hover",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
        note ? "text-text-secondary" : "text-accent"
      )}
    >
      <span className="truncate">{note || t("asset.addWhy")}</span>
      <Pencil className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-60" aria-hidden="true" />
    </button>
  );
}
