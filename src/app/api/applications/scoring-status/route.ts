import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { readScoringStates } from "@/lib/scoring/read-submission";

export const dynamic = "force-dynamic";

const uuidListSchema = z
  .array(z.string().uuid())
  .min(1)
  .max(25);

export async function GET(request: NextRequest) {
  const rawIds = request.nextUrl.searchParams.get("ids") ?? "";
  const parsedIds = uuidListSchema.safeParse(
    rawIds
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean)
  );

  if (!parsedIds.success) {
    return NextResponse.json(
      { error: "Provide 1 to 25 valid application IDs." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: "Not authenticated." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const states = await readScoringStates(parsedIds.data, { db: supabase, requireAvailable: true });
    return NextResponse.json(
      { statuses: Object.fromEntries(states) },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to check scoring status." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
