"use client";

import { ArrowRight, Mail } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { Button, Callout, Field, Input, PasswordInput } from "@/components/ui";
import type { LoginFormState } from "@/lib/auth/actions";

type Notice = { tone: "info" | "warning" | "success"; text: string } | null;

/** Sign-in form shared by both doors. The server action is bound to the door by the page. */
export function LoginForm({
  action,
  variant,
  next,
  notice,
  emailPlaceholder,
}: {
  action: (prev: LoginFormState, formData: FormData) => Promise<LoginFormState>;
  variant: "ceo" | "sales";
  next?: string;
  notice?: Notice;
  emailPlaceholder?: string;
}) {
  const [state, formAction, pending] = useActionState(action, { error: null, email: "", attempt: 0 });
  const [capsLock, setCapsLock] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);

  // After a failed attempt, clear and refocus the password field.
  useEffect(() => {
    if (state.attempt > 0 && passwordRef.current) {
      passwordRef.current.value = "";
      passwordRef.current.focus();
    }
  }, [state.attempt]);

  const caps = (e: React.KeyboardEvent<HTMLInputElement>) => setCapsLock(e.getModifierState?.("CapsLock") ?? false);

  return (
    <form action={formAction} className="space-y-4" noValidate={false} aria-describedby={state.error ? "login-error" : undefined}>
      {state.error ? (
        <div id="login-error" aria-live="assertive">
          <Callout tone="danger">{state.error}</Callout>
        </div>
      ) : notice ? (
        <Callout tone={notice.tone}>{notice.text}</Callout>
      ) : null}
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <Field label="Work email" htmlFor="email">
        <Input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          placeholder={emailPlaceholder ?? "name@tamratrading.example"}
          defaultValue={state.email}
          leadingIcon={<Mail />}
          invalid={!!state.error}
          autoFocus={!state.email}
          required
          maxLength={254}
        />
      </Field>
      <Field label="Password" htmlFor="password" hint={capsLock ? "Caps Lock is on." : undefined}>
        <PasswordInput
          ref={passwordRef}
          id="password"
          name="password"
          autoComplete="current-password"
          invalid={!!state.error}
          required
          maxLength={200}
          onKeyUp={caps}
          onKeyDown={caps}
          autoFocus={!!state.email}
        />
      </Field>
      <Button
        type="submit"
        size="lg"
        variant={variant === "ceo" ? "primary" : "accent"}
        className="w-full"
        loading={pending}
        trailingIcon={pending ? undefined : <ArrowRight className="size-4" aria-hidden />}
      >
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
