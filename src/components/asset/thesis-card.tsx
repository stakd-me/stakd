"use client";

import { useState } from "react";
import { NotebookPen } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { StatusPill } from "@/components/ui/status-pill";
import { useTranslation } from "@/hooks/use-translation";
import { useVaultStore } from "@/lib/store";
import { ASSET_NOTES_KEY, parseAssetNotes, withAssetNote } from "@/lib/asset-notes";
import { controlBaseClass } from "@/lib/control-styles";
import { cn } from "@/lib/utils";

/**
 * Why you hold this, in your own words, with a date to re-read it. A
 * decision journal is only useful if the reasoning sits next to the price.
 */
export function ThesisCard({ assetKey, symbol }: { assetKey: string; symbol: string }) {
  const { t, formatDate } = useTranslation();
  const json = useVaultStore((s) => s.vault.settings[ASSET_NOTES_KEY]);
  const note = parseAssetNotes(json)[assetKey] ?? null;
  const [editing, setEditing] = useState(false);
  const [thesis, setThesis] = useState("");
  const [reviewAt, setReviewAt] = useState("");

  const start = () => {
    setThesis(note?.thesis ?? "");
    setReviewAt(note?.reviewAt ?? "");
    setEditing(true);
  };

  const save = () => {
    useVaultStore.getState().updateVault((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        [ASSET_NOTES_KEY]: withAssetNote(prev.settings[ASSET_NOTES_KEY], assetKey, { thesis, reviewAt: reviewAt || undefined }),
      },
    }));
    setEditing(false);
  };

  const today = new Date().toISOString().slice(0, 10);
  const due = note?.reviewAt && note.reviewAt <= today;

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-heading text-text-primary">{t("asset.thesisTitle")}</h2>
        {note && !editing ? (
          <Button variant="ghost" size="sm" onClick={start}>
            {t("common.edit")}
          </Button>
        ) : null}
      </div>
      {editing ? (
        <div className="space-y-3">
          <FormField label={t("asset.thesisLabel", { symbol })} htmlFor="thesis-text">
            <textarea
              id="thesis-text"
              rows={4}
              maxLength={1000}
              value={thesis}
              onChange={(e) => setThesis(e.target.value)}
              placeholder={t("asset.thesisPlaceholder")}
              className={cn(controlBaseClass, "h-auto resize-y py-2 leading-5")}
            />
          </FormField>
          <FormField label={t("asset.reviewOn")} htmlFor="thesis-review">
            <Input id="thesis-review" type="date" value={reviewAt} onChange={(e) => setReviewAt(e.target.value)} />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setEditing(false)}>
              {t("common.cancel")}
            </Button>
            <Button size="sm" onClick={save}>
              {t("common.save")}
            </Button>
          </div>
        </div>
      ) : note ? (
        <>
          <p className="whitespace-pre-line text-body leading-6 text-text-secondary">{note.thesis}</p>
          <div className="flex flex-wrap gap-2">
            {note.reviewAt ? (
              <StatusPill tone={due ? "warning" : "neutral"}>
                {t(due ? "asset.reviewDue" : "asset.reviewOnDate", {
                  date: formatDate(new Date(`${note.reviewAt}T00:00:00Z`), { year: "numeric", month: "short", day: "numeric" }),
                })}
              </StatusPill>
            ) : null}
          </div>
        </>
      ) : (
        <div className="flex flex-col items-start gap-3">
          <p className="text-body text-text-secondary">{t("asset.thesisEmpty")}</p>
          <Button variant="outline" size="sm" onClick={start}>
            <NotebookPen className="h-4 w-4" aria-hidden="true" />
            {t("asset.thesisAdd")}
          </Button>
        </div>
      )}
    </Card>
  );
}
