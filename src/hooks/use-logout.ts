"use client";

import { useCallback } from "react";
import { useAuthStore, useVaultStore } from "@/lib/store";
import { clearEncKey } from "@/lib/crypto/key-store";

/** End the session: server cookie, local key, decrypted vault. */
export function useLogout() {
  const clearAuth = useAuthStore((s) => s.clearAuth);
  const clearVault = useVaultStore((s) => s.clearVault);
  return useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    } catch {
      // The session may already be gone; the local key still must go.
    }
    await clearEncKey();
    clearVault();
    clearAuth();
  }, [clearAuth, clearVault]);
}
