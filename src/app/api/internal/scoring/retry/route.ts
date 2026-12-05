import { timingSafeEqual, createHash } from "node:crypto";
import { processApplicationScoring } from "@/lib/scoring/application-scoring";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
const digest = (value: string) => createHash("sha256").update(value).digest();

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization");
  if (
    !secret ||
    secret.length < 32 ||
    !header ||
    !timingSafeEqual(digest(header), digest("Bearer " + secret))
  ) {
    return new Response(null, { status: 401 });
  }
  const results = await Promise.all([processApplicationScoring(), processApplicationScoring()]);
  return Response.json(
    { committed: results.filter((r) => r === "committed").length },
    { status: results.includes("unavailable") ? 503 : 200, headers: { "Cache-Control": "no-store" } }
  );
}

// Vercel's fallback scheduler uses GET. Both adapters require the same bearer secret.
export const GET = POST;
