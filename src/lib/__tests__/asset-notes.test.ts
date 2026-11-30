import { describe, expect, it } from "vitest";
import { parseAssetNotes, withAssetNote } from "@/lib/asset-notes";

describe("asset notes", () => {
  it("adds, trims, replaces and removes a note", () => {
    const now = new Date("2026-11-30T00:00:00Z");
    let json = withAssetNote(undefined, "BTC:bitcoin", { thesis: "  core  ", reviewAt: "2027-01-15" }, now);
    expect(parseAssetNotes(json)).toEqual({
      "BTC:bitcoin": { thesis: "core", reviewAt: "2027-01-15", updatedAt: now.toISOString() },
    });
    json = withAssetNote(json, "BTC:bitcoin", { thesis: " " }, now);
    expect(parseAssetNotes(json)).toEqual({});
  });

  it("survives junk", () => {
    expect(parseAssetNotes("not json")).toEqual({});
    expect(parseAssetNotes("[1,2]")).toEqual({});
  });
});
