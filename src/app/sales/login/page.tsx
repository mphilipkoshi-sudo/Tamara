import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/shell";
import { LoginForm } from "@/app/ceo/login/_components/LoginForm";
import { loginSalesAction } from "@/lib/auth/actions";
import { safeNext } from "@/lib/auth/constants";
import { getCurrentUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Sales team sign-in", robots: { index: false } };
export const dynamic = "force-dynamic";

type Search = { next?: string; expired?: string; signedout?: string; error?: string };

const ERRORS: Record<string, string> = {
  invalid: "Incorrect email or password.",
  locked: "Too many failed attempts. Sign-in is paused for this account; try again in 15 minutes.",
  throttled: "Too many sign-in attempts from this network. Try again in 15 minutes.",
  bad_request: "Enter your work email and password.",
};

export default async function SalesLoginPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const next = safeNext("sales", sp.next);
  if (await getCurrentUser("sales")) redirect(next);

  const notice = sp.error
    ? ({ tone: "warning", text: ERRORS[sp.error] ?? ERRORS.invalid } as const)
    : sp.signedout
    ? ({ tone: "success", text: "You have been signed out." } as const)
    : sp.expired
      ? ({ tone: "info", text: "Your session has ended. Please sign in again." } as const)
      : null;

  return (
    <AuthCard
      variant="sales"
      title="Sales team sign-in"
      subtitle="Use your Tamra work email."
      footer="Forgot your password? Ask the CEO's office to reset it."
    >
      <LoginForm action={loginSalesAction} variant="sales" next={next === "/sales" ? undefined : next} notice={notice} />
    </AuthCard>
  );
}
