"use server";

import { revalidatePath } from "next/cache";
import {
  createUser,
  requireUser,
  resetPassword,
  setActive,
  updateUser,
  UserAdminError,
} from "@/lib/auth";

// Server actions for /ceo/users. Every action re-checks the session (requireUser(["ceo"])); the
// functions in @/lib/auth/users check the CEO role again and write the user_created / user_updated audit rows.

export type UserActionState = {
  ok: boolean;
  message: string | null;
  /** Generated password, returned ONCE to the CEO's browser; never stored or logged. */
  password?: string | null;
  email?: string;
  /** Changes each submit so the client can react to a fresh result. */
  nonce?: number;
};

const str = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" ? v.trim() : "";
};

function fail(err: unknown): UserActionState {
  if (err instanceof UserAdminError) return { ok: false, message: err.message, nonce: Date.now() };
  console.error("[users] action failed", err);
  return { ok: false, message: "Something went wrong. Please try again.", nonce: Date.now() };
}

export async function createUserAction(_prev: UserActionState, form: FormData): Promise<UserActionState> {
  const actor = await requireUser(["ceo"]);
  const role = str(form, "role") === "ceo" ? "ceo" : "sales";
  const password = str(form, "password");
  try {
    const { user, temporaryPassword } = await createUser(actor, {
      email: str(form, "email"),
      name: str(form, "name"),
      role,
      ownerId: role === "sales" ? str(form, "ownerId") || null : null,
      password: password || undefined,
    });
    revalidatePath("/ceo/users");
    return {
      ok: true,
      message: `${user.name} can now sign in at the ${user.role === "ceo" ? "Executive" : "Sales"} door.`,
      password: temporaryPassword,
      email: user.email,
      nonce: Date.now(),
    };
  } catch (err) {
    return fail(err);
  }
}

export async function updateUserAction(_prev: UserActionState, form: FormData): Promise<UserActionState> {
  const actor = await requireUser(["ceo"]);
  const id = str(form, "id");
  const role = str(form, "role") === "ceo" ? "ceo" : "sales";
  try {
    const user = await updateUser(actor, id, {
      name: str(form, "name"),
      email: str(form, "email"),
      role,
      ownerId: role === "sales" ? str(form, "ownerId") || null : null,
    });
    revalidatePath("/ceo/users");
    return { ok: true, message: `${user.name} updated.`, nonce: Date.now() };
  } catch (err) {
    return fail(err);
  }
}

export async function resetPasswordAction(_prev: UserActionState, form: FormData): Promise<UserActionState> {
  const actor = await requireUser(["ceo"]);
  try {
    const { user, temporaryPassword } = await resetPassword(actor, str(form, "id"));
    revalidatePath("/ceo/users");
    return {
      ok: true,
      message: `${user.name} has been signed out everywhere. Share the new password securely.`,
      password: temporaryPassword,
      email: user.email,
      nonce: Date.now(),
    };
  } catch (err) {
    return fail(err);
  }
}

export async function setActiveAction(_prev: UserActionState, form: FormData): Promise<UserActionState> {
  const actor = await requireUser(["ceo"]);
  const active = str(form, "active") === "true";
  try {
    const user = await setActive(actor, str(form, "id"), active);
    revalidatePath("/ceo/users");
    return {
      ok: true,
      message: active ? `${user.name} can sign in again.` : `${user.name} is deactivated and signed out on their next request.`,
      nonce: Date.now(),
    };
  } catch (err) {
    return fail(err);
  }
}
