import Link from "next/link";
import { AuthShell } from "../components/AuthShell";
import { RecoveryForm } from "./form";

export const metadata = {
  referrer: "no-referrer" as const,
  robots: { index: false },
};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; error?: string }>;
}) {
  const { code, error } = await searchParams;
  return (
    <AuthShell context="reset">
      <RecoveryForm key={code ?? "request"} code={code} expired={Boolean(error)} />
      <Link href="/login" className="mt-6 inline-block text-sm underline">
        Back to sign in
      </Link>
    </AuthShell>
  );
}
