import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/shell";
import { loginCeoAction } from "@/lib/auth/actions";
import { safeNext } from "@/lib/auth/constants";
import { getCurrentUser } from "@/lib/auth/session";
import { LoginForm } from "./_components/LoginForm";

export const metadata: Metadata = { title: "Executive sign-in", robots: { index: false } };
export const dynamic = "force-dynamic";

type Search = { next?: string; expired?: string; signedout?: string; error?: string };

const ERRORS: Record<string, string> = {
  invalid: "Incorrect email or password.",
  locked: "Too many failed attempts. Sign-in is paused for this account; try again in 15 minutes.",
  throttled: "Too many sign-in attempts from this network. Try again in 15 minutes.",
  bad_request: "Enter your work email and password.",
};

export default async function CeoLoginPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const next = safeNext("ceo", sp.next);
  // Already signed in at this door: go straight in.
  if (await getCurrentUser("ceo")) redirect(next);

  const notice = sp.error
    ? ({ tone: "warning", text: ERRORS[sp.error] ?? ERRORS.invalid } as const)
    : sp.signedout
    ? ({ tone: "success", text: "You have been signed out." } as const)
    : sp.expired
      ? ({ tone: "info", text: "Your session has ended. Please sign in again." } as const)
      : null;

  return (
    <AuthCard
      variant="ceo"
      title="Executive sign-in"
      subtitle="For the Chief Executive's office only."
      footer="Every sign-in is recorded. Sessions end after 8 hours."
    >
      <LoginForm action={loginCeoAction} variant="ceo" next={next === "/ceo" ? undefined : next} notice={notice} />
    </AuthCard>
  );
}
