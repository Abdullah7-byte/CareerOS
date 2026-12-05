"use server";

import { createClient } from "@supabase/supabase-js";
import { createClient as createAppClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, newPasswordLengthMessage } from "@/lib/auth/password-policy";

async function resolveOrigin() {
  const hdrs = await headers();
  const originHeader = hdrs.get("origin");
  if (originHeader) return new URL(originHeader);

  const referer = hdrs.get("referer");
  if (referer) {
    try {
      return new URL(new URL(referer).origin);
    } catch {
      // Ignore malformed referer and fall back to host headers.
    }
  }

  const host = hdrs.get("x-forwarded-host") ?? hdrs.get("host");
  if (host) {
    const proto =
      hdrs.get("x-forwarded-proto") ??
      (host.startsWith("127.0.0.1") || host.startsWith("localhost") ? "http" : "https");
    return new URL(`${proto}://${host}`);
  }

  throw new Error("Unable to determine request origin.");
}

async function recoveryClient() {
  const jar = await cookies();
  const origin = await resolveOrigin();
  const storageKey = "careeros-recovery";
  const verifier = storageKey + "-code-verifier";
  // Only the PKCE verifier crosses requests. The recovered session stays in memory.
  const session = new Map<string, string>();
  const options = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: origin.protocol === "https:",
    path: "/reset-password",
  };
  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: {
        flowType: "pkce",
        detectSessionInUrl: false,
        autoRefreshToken: false,
        storageKey,
        storage: {
          getItem(key: string) {
            return (
              (key === verifier ? jar.get(key)?.value : session.get(key)) ??
              null
            );
          },
          setItem(key: string, value: string) {
            if (key === verifier)
              jar.set(key, value, { ...options, maxAge: 3600 });
            else session.set(key, value);
          },
          removeItem(key: string) {
            if (key === verifier) jar.set(key, "", { ...options, maxAge: 0 });
            else session.delete(key);
          },
        },
      },
    }
  );
  return { client, origin };
}

export async function recover(
  _previous: string,
  form: FormData
): Promise<string> {
  let client;
  let origin;
  try {
    ({ client, origin } = await recoveryClient());
  } catch {
    return "We couldn't verify the request origin. Please reload and try again.";
  }

  const code = form.get("code");
  if (code === null) {
    const email = String(form.get("email") ?? "").trim();
    if (!email || email.length > 254) return "Enter a valid email address.";
    const { error } = await client.auth.resetPasswordForEmail(email, {
      redirectTo: new URL("/reset-password", origin).href,
    });
    if (error?.status === 429)
      return "Please wait before requesting another link.";
    if (error) return "We couldn't send the link. Please try again.";
    return "sent";
  }
  const password = form.get("password");
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH)
    return newPasswordLengthMessage;
  if (password !== form.get("confirm")) return "Passwords do not match.";
  if (typeof code !== "string" || !code)
    return "Request a fresh link and open it in this browser.";
  const { data, error } = await client.auth.exchangeCodeForSession(code);
  if (error || !("redirectType" in data) || data.redirectType !== "recovery")
    return "This link is invalid or expired. Request a fresh link and open it in this browser.";
  const result = await client.auth.updateUser({ password });
  await client.auth.signOut({ scope: result.error ? "local" : "global" });
  if (result.error)
    return "The password change failed. Request a fresh link and choose another password.";
  const app = await createAppClient();
  await app.auth.signOut({ scope: "local" });
  redirect("/login?reset=success");
}
