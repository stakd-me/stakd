"use client";

import { useState } from "react";

const KEY = "pos:visits";
/** A gap this long between page loads starts a new visit. */
const NEW_VISIT_MS = 30 * 60 * 1000;

interface Visits {
  current: string;
  previous: string | null;
}

// Computed once per page load, so navigating back to the dashboard does not
// count as a new visit.
let resolved: string | null | undefined;

function resolvePreviousVisit(now: Date): string | null {
  if (resolved !== undefined) return resolved;
  let stored: Visits | null = null;
  try {
    const raw = window.localStorage.getItem(KEY);
    stored = raw ? (JSON.parse(raw) as Visits) : null;
  } catch {
    stored = null;
  }
  const currentMs = stored ? new Date(stored.current).getTime() : NaN;
  let next: Visits;
  if (!stored || !Number.isFinite(currentMs)) {
    next = { current: now.toISOString(), previous: null };
  } else if (now.getTime() - currentMs > NEW_VISIT_MS) {
    next = { current: now.toISOString(), previous: stored.current };
  } else {
    next = { current: now.toISOString(), previous: stored.previous ?? null };
  }
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private mode or blocked storage: the card simply does not show.
  }
  resolved = next.previous;
  return resolved;
}

/**
 * When the person last opened the app before this visit. Only the
 * timestamp is kept (in this browser); the figures are recomputed from the
 * vault and daily closes, so nothing about the portfolio is stored in the clear.
 */
export function useLastVisit(): string | null {
  const [previous] = useState(() => (typeof window === "undefined" ? null : resolvePreviousVisit(new Date())));
  return previous;
}
