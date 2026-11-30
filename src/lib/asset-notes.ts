/**
 * Per-asset notes kept in the vault's settings (encrypted with everything
 * else): why you hold it, and when to look at that reasoning again.
 */

export const ASSET_NOTES_KEY = "assetNotes";

export interface AssetNote {
  thesis: string;
  /** YYYY-MM-DD, optional. */
  reviewAt?: string;
  updatedAt: string;
}

export function parseAssetNotes(json: string | undefined): Record<string, AssetNote> {
  if (!json) return {};
  try {
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, AssetNote>) : {};
  } catch {
    return {};
  }
}

export function withAssetNote(
  json: string | undefined,
  key: string,
  note: Omit<AssetNote, "updatedAt"> | null,
  now = new Date()
): string {
  const notes = parseAssetNotes(json);
  if (!note || !note.thesis.trim()) {
    delete notes[key];
  } else {
    notes[key] = {
      thesis: note.thesis.trim().slice(0, 1000),
      ...(note.reviewAt ? { reviewAt: note.reviewAt } : {}),
      updatedAt: now.toISOString(),
    };
  }
  return JSON.stringify(notes);
}
