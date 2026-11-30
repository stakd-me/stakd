import { NextRequest, NextResponse } from "next/server";
import { authenticateRequest, authError } from "@/lib/auth-guard";
import { rateLimit } from "@/lib/redis";
import { getDailyCloses } from "@/lib/pricing/daily-history";

const MAX_IDS = 40;
const ID_PATTERN = /^[a-z0-9-]{1,100}$/;

export async function GET(req: NextRequest) {
  const payload = await authenticateRequest(req);
  if (!payload) return authError();

  const allowed = await rateLimit(`ratelimit:prices-daily:${payload.sub}`, 20, 60);
  if (!allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const ids = Array.from(
    new Set(
      (req.nextUrl.searchParams.get("ids") ?? "")
        .split(",")
        .map((value) => value.trim().toLowerCase())
        .filter((value) => ID_PATTERN.test(value))
    )
  ).slice(0, MAX_IDS);

  if (ids.length === 0) {
    return NextResponse.json({ error: "ids query parameter is required" }, { status: 400 });
  }

  try {
    const closes = await getDailyCloses(ids);
    return NextResponse.json(
      { closes },
      { headers: { "Cache-Control": "private, max-age=3600" } }
    );
  } catch (error) {
    console.error("GET /api/prices/daily error:", error);
    return NextResponse.json({ error: "Failed to get daily prices" }, { status: 500 });
  }
}
