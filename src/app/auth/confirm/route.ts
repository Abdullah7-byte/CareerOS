import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  let confirmed = false;
  if (code) {
    const client = await createClient();
    const { data, error } = await client.auth.exchangeCodeForSession(code);
    if (!error && data.user?.email_confirmed_at) {
      // Confirming an address finishes registration. Sign-in is a separate step.
      await client.auth.signOut({ scope: "local" });
      confirmed = true;
    }
  }
  const response = new NextResponse(null, {
    status: 303,
    headers: { Location: confirmed ? "/login?confirmation=success" : "/login?confirmation=check" },
  });
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
