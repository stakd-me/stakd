"use client";

import { useMemo, useState } from "react";
import { Target } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { useTranslation } from "@/hooks/use-translation";
import { usePrivacy } from "@/hooks/use-privacy";
import { useVaultStore } from "@/lib/store";
import { goalProgress } from "@/lib/services/insights";
import { formatUsd } from "@/lib/utils";

const RADIUS = 50;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** Settings keys; the goal lives in the encrypted vault like everything else. */
export const GOAL_AMOUNT_KEY = "goalAmountUsd";
export const GOAL_DATE_KEY = "goalDate";

export function GoalCard({ totalValue }: { totalValue: number }) {
  const { t, formatDate } = useTranslation();
  const { mask } = usePrivacy();
  const settings = useVaultStore((s) => s.vault.settings);
  const [editing, setEditing] = useState(false);

  const goal = Number(settings[GOAL_AMOUNT_KEY] ?? "");
  const goalDate = settings[GOAL_DATE_KEY] || null;
  const progress = useMemo(
    () => goalProgress(totalValue, goal, goalDate, new Date()),
    [totalValue, goal, goalDate]
  );

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-heading text-text-primary">{t("insights.goalTitle")}</h2>
        {progress ? (
          <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
            {t("common.edit")}
          </Button>
        ) : null}
      </div>
      {progress ? (
        <div className="flex items-center gap-5">
          <svg width="104" height="104" viewBox="0 0 120 120" role="img" aria-label={t("insights.goalRing", { percent: progress.percent.toFixed(0) })} className="shrink-0">
            <circle cx="60" cy="60" r={RADIUS} fill="none" stroke="var(--bg-hover)" strokeWidth="12" />
            <circle
              cx="60"
              cy="60"
              r={RADIUS}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={`${(progress.percent / 100) * CIRCUMFERENCE} ${CIRCUMFERENCE}`}
              transform="rotate(-90 60 60)"
            />
            <text x="60" y="66" textAnchor="middle" fill="var(--text-primary)" fontSize="20" style={{ fontFamily: "var(--font-mono-stack)" }}>
              {progress.percent.toFixed(0)}%
            </text>
          </svg>
          <div className="min-w-0 space-y-1">
            <p className="font-mono text-num-lg tabular text-text-primary">{mask(formatUsd(goal))}</p>
            {goalDate ? (
              <p className="text-caption text-text-subtle">
                {t("insights.goalBy", { date: formatDate(new Date(goalDate), { month: "short", year: "numeric" }) })}
              </p>
            ) : null}
            <p className="text-caption text-text-secondary">
              {progress.toGo > 0
                ? t("insights.goalToGo", { amount: mask(formatUsd(progress.toGo)) })
                : t("insights.goalReached")}
            </p>
            {progress.perMonth && progress.toGo > 0 ? (
              <p className="text-caption text-text-subtle">
                {t("insights.goalPace", { amount: mask(formatUsd(progress.perMonth)), months: String(progress.monthsLeft) })}
              </p>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="flex grow flex-col items-start justify-between gap-3">
          <p className="text-body text-text-secondary">{t("insights.goalEmpty")}</p>
          <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
            <Target className="h-4 w-4" aria-hidden="true" />
            {t("insights.goalSet")}
          </Button>
        </div>
      )}
      {editing ? (
        <GoalDialog
          initialAmount={goal > 0 ? String(goal) : ""}
          initialDate={goalDate ?? ""}
          onClose={() => setEditing(false)}
        />
      ) : null}
    </Card>
  );
}

function GoalDialog({
  initialAmount,
  initialDate,
  onClose,
}: {
  initialAmount: string;
  initialDate: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [amount, setAmount] = useState(initialAmount);
  const [date, setDate] = useState(initialDate.slice(0, 10));
  const parsed = Number(amount);
  const valid = amount === "" || (Number.isFinite(parsed) && parsed > 0);

  const save = (clear = false) => {
    useVaultStore.getState().updateVault((prev) => {
      const settings = { ...prev.settings };
      if (clear || amount === "") {
        delete settings[GOAL_AMOUNT_KEY];
        delete settings[GOAL_DATE_KEY];
      } else {
        settings[GOAL_AMOUNT_KEY] = String(parsed);
        if (date) settings[GOAL_DATE_KEY] = date;
        else delete settings[GOAL_DATE_KEY];
      }
      return { ...prev, settings };
    });
    onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={t("insights.goalDialogTitle")}
      description={t("insights.goalDialogBody")}
      footer={
        <>
          {initialAmount ? (
            <Button variant="ghost" onClick={() => save(true)}>
              {t("insights.goalClear")}
            </Button>
          ) : null}
          <Button variant="outline" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button onClick={() => save()} disabled={!valid}>
            {t("common.save")}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={t("insights.goalAmount")} htmlFor="goal-amount">
          <Input
            id="goal-amount"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
            aria-invalid={!valid}
            className="font-mono tabular"
            placeholder="60000"
          />
        </FormField>
        <FormField label={t("insights.goalDate")} htmlFor="goal-date">
          <Input id="goal-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </FormField>
      </div>
    </Dialog>
  );
}
