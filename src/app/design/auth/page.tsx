import { Mail } from "lucide-react";
import { AuthCard } from "@/components/shell/AuthCard";
import { Button, Callout, Field, Input, PasswordInput } from "@/components/ui";

export const metadata = { title: "Sign-in preview" };

/** Preview of the AuthCard layout. The real login pages (Auth lane) live at /ceo/login and /sales/login. */
export default async function AuthPreview({ searchParams }: { searchParams: Promise<{ variant?: string; error?: string }> }) {
  const { variant: v, error } = await searchParams;
  const variant = v === "sales" ? "sales" : "ceo";
  return (
    <AuthCard
      variant={variant}
      title={variant === "ceo" ? "Executive sign-in" : "Sales team sign-in"}
      subtitle={variant === "ceo" ? "For the Chief Executive's office only." : "Use your Tamra work email."}
      footer="Trouble signing in? Contact the CEO's office to reset access."
    >
      <form className="space-y-4" action="#">
        {error ? <Callout tone="danger">Incorrect email or password.</Callout> : null}
        <Field label="Work email" htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="username" placeholder="name@tamra.ae" leadingIcon={<Mail />} required />
        </Field>
        <Field label="Password" htmlFor="password">
          <PasswordInput id="password" name="password" autoComplete="current-password" required />
        </Field>
        <Button type="submit" size="lg" variant={variant === "ceo" ? "primary" : "accent"} className="w-full">
          Sign in
        </Button>
      </form>
    </AuthCard>
  );
}
