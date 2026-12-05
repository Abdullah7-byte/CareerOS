import LoginForm from "./login-form";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ reset?: string; confirmation?: string }> }) {
  const { reset, confirmation } = await searchParams;
  let notice: string | undefined;
  if (reset === "success") notice = "Password updated. Sign in with your new password.";
  if (confirmation === "success") notice = "Email confirmed. Sign in to open your workspace.";
  if (confirmation === "check") notice = "This confirmation link could not be verified in this browser. If you already confirmed your email, sign in. Otherwise, open your latest confirmation email in the browser you registered with.";
  return <LoginForm notice={notice} />;
}
