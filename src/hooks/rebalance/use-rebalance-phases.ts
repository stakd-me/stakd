"use client";

import { useEffect, useMemo } from "react";
import { useTranslation } from "@/hooks/use-translation";
import type {
  RebalanceLog,
  RebalanceSession,
  Suggestion,
  TargetRow,
  TokenCategory,
  TokenGroup,
} from "@/components/rebalance/types";

export type RebalancePhase = "setup" | "analysis" | "execution";

interface RebalancePhaseInputs {
  activePhase: RebalancePhase;
  setActivePhase: (phase: RebalancePhase) => void;
  phaseInitialized: boolean;
  setPhaseInitialized: (initialized: boolean) => void;
  targets: TargetRow[];
  groups: TokenGroup[];
  categories: TokenCategory[];
  logs: RebalanceLog[];
  targetedSuggestions: Suggestion[];
  untargetedSuggestions: Suggestion[];
  activeSessions: RebalanceSession[];
  pastSessions: RebalanceSession[];
}

/**
 * Phase navigation for the rebalance screen: picks the initial phase from
 * the vault contents and derives per-phase visibility flags and counts.
 */
export function useRebalancePhases({
  activePhase,
  setActivePhase,
  phaseInitialized,
  setPhaseInitialized,
  targets,
  groups,
  categories,
  logs,
  targetedSuggestions,
  untargetedSuggestions,
  activeSessions,
  pastSessions,
}: RebalancePhaseInputs) {
  const { t } = useTranslation();

  // Tabs: Plan ("analysis"), Targets ("setup"), History ("execution").
  // Land on Plan once there are targets to plan against, else on Targets.
  useEffect(() => {
    if (phaseInitialized) return;
    if (targets.length > 0 || activeSessions.length > 0) {
      setActivePhase("analysis");
      setPhaseInitialized(true);
      return;
    }
    if (untargetedSuggestions.length > 0 || groups.length > 0 || categories.length > 0) {
      setActivePhase("setup");
      setPhaseInitialized(true);
    }
  }, [
    activeSessions.length,
    categories.length,
    groups.length,
    phaseInitialized,
    setActivePhase,
    setPhaseInitialized,
    targets.length,
    untargetedSuggestions.length,
  ]);

  const showSetupPhase = activePhase === "setup";
  const showAnalysisPhase = activePhase === "analysis";
  const showExecutionPhase = activePhase === "execution";

  const setupPhaseCount = targets.length;
  // Plan counts what asks for action: trades to make and sessions under way.
  const analysisPhaseCount =
    targetedSuggestions.filter((s) => s.action !== "hold").length + activeSessions.length;
  const executionPhaseCount = pastSessions.length + logs.length;
  const phaseOptions = useMemo(
    () => [
      {
        value: "analysis" as const,
        label: t("rebalance.tabPlan"),
        description: t("rebalance.tabPlanHelp"),
        count: analysisPhaseCount,
      },
      {
        value: "setup" as const,
        label: t("rebalance.tabTargets"),
        description: t("rebalance.tabTargetsHelp"),
        count: setupPhaseCount,
      },
      {
        value: "execution" as const,
        label: t("rebalance.tabHistory"),
        description: t("rebalance.tabHistoryHelp"),
        count: executionPhaseCount,
      },
    ],
    [analysisPhaseCount, executionPhaseCount, setupPhaseCount, t]
  );

  return {
    showSetupPhase,
    showAnalysisPhase,
    showExecutionPhase,
    phaseOptions,
  };
}
