"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Portal } from "./constants";
import { performLogin } from "./login";
import { clientIp } from "./session";

export interface LoginFormState {
  error: string | null;
  email: string;
  /** Bumped on each failed submit so the form can refocus the password. */
  attempt: number;
}

async function run(portal: Portal, prev: LoginFormState, formData: FormData): Promise<LoginFormState> {
  const email = String(formData.get("email") ?? "").slice(0, 254);
  const ip = clientIp(await headers());
  const res = await performLogin(
    portal,
    { email, password: formData.get("password"), next: formData.get("next") },
    ip,
  );
  if (res.ok) redirect(res.redirectTo);
  return { error: res.error, email, attempt: (prev?.attempt ?? 0) + 1 };
}

/** Server action for the CEO door. */
export async function loginCeoAction(prev: LoginFormState, formData: FormData): Promise<LoginFormState> {
  return run("ceo", prev, formData);
}

/** Server action for the sales door. */
export async function loginSalesAction(prev: LoginFormState, formData: FormData): Promise<LoginFormState> {
  return run("sales", prev, formData);
}
