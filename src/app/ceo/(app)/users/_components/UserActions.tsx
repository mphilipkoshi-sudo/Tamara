"use client";

import { KeyRound, Pencil, UserCheck, UserX } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { Button, Callout, Dialog, useToast } from "@/components/ui";
import { resetPasswordAction, setActiveAction, updateUserAction, type UserActionState } from "../actions";
import { PasswordReveal } from "./PasswordReveal";
import { UserFields, type OwnerOption } from "./UserFields";

const initial: UserActionState = { ok: false, message: null };

export type ManagedUserView = {
  id: string;
  name: string;
  email: string;
  role: "ceo" | "sales";
  ownerId: string | null;
  active: boolean;
};

type Mode = "edit" | "reset" | "active" | null;

/** Row actions: edit, reset password (shows the new password once), deactivate / reactivate. */
export function UserActions({ user, owners, isSelf }: { user: ManagedUserView; owners: OwnerOption[]; isSelf: boolean }) {
  const [mode, setMode] = useState<Mode>(null);
  const [dismissed, setDismissed] = useState<Record<string, number | undefined>>({});
  const [editState, editAction, editPending] = useActionState(updateUserAction, initial);
  const [resetState, resetAction, resetPending] = useActionState(resetPasswordAction, initial);
  const [activeState, activeAction, activePending] = useActionState(setActiveAction, initial);
  const { toast } = useToast();

  const fresh = (k: string, s: UserActionState) => s.nonce !== undefined && s.nonce !== dismissed[k];
  const close = () => {
    setDismissed({ edit: editState.nonce, reset: resetState.nonce, active: activeState.nonce });
    setMode(null);
  };

  // Success without a password to show: toast and close.
  useEffect(() => {
    if (editState.ok && editState.nonce) {
      toast({ tone: "success", title: editState.message ?? "Saved" });
      close();
    }
  }, [editState.nonce]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (activeState.ok && activeState.nonce) {
      toast({ tone: "success", title: activeState.message ?? "Saved" });
      close();
    }
  }, [activeState.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const showResetPassword = fresh("reset", resetState) && resetState.ok && Boolean(resetState.password);

  return (
    <div className="flex justify-end gap-1">
      <Button size="icon" variant="ghost" aria-label={`Edit ${user.name}`} title="Edit" onClick={() => setMode("edit")}>
        <Pencil className="size-4" aria-hidden />
      </Button>
      <Button size="icon" variant="ghost" aria-label={`Reset password for ${user.name}`} title="Reset password" onClick={() => setMode("reset")}>
        <KeyRound className="size-4" aria-hidden />
      </Button>
      {!isSelf ? (
        <Button
          size="icon"
          variant="ghost"
          aria-label={user.active ? `Deactivate ${user.name}` : `Reactivate ${user.name}`}
          title={user.active ? "Deactivate" : "Reactivate"}
          onClick={() => setMode("active")}
        >
          {user.active ? <UserX className="size-4" aria-hidden /> : <UserCheck className="size-4" aria-hidden />}
        </Button>
      ) : null}

      <Dialog open={mode === "edit"} onClose={close} size="lg" title={`Edit ${user.name}`} description="Changing access signs the user out.">
        <form action={editAction} className="space-y-5">
          <input type="hidden" name="id" value={user.id} />
          {fresh("edit", editState) && !editState.ok && editState.message ? <Callout tone="danger">{editState.message}</Callout> : null}
          <UserFields
            owners={owners}
            idPrefix={`edit-${user.id}`}
            defaults={{ name: user.name, email: user.email, role: user.role, ownerId: user.ownerId }}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={close}>Cancel</Button>
            <Button type="submit" loading={editPending}>Save changes</Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={mode === "reset"}
        onClose={close}
        title={showResetPassword ? "New password" : `Reset password for ${user.name}?`}
        description={showResetPassword ? (resetState.message ?? undefined) : "A strong password is generated and shown once. The user is signed out on every device."}
      >
        {showResetPassword && resetState.password ? (
          <div className="space-y-5">
            <PasswordReveal email={resetState.email} password={resetState.password} />
            <div className="flex justify-end"><Button onClick={close}>Done</Button></div>
          </div>
        ) : (
          <form action={resetAction} className="space-y-5">
            <input type="hidden" name="id" value={user.id} />
            {fresh("reset", resetState) && !resetState.ok && resetState.message ? <Callout tone="danger">{resetState.message}</Callout> : null}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={close}>Cancel</Button>
              <Button type="submit" variant="primary" loading={resetPending} leadingIcon={<KeyRound className="size-4" aria-hidden />}>
                Generate new password
              </Button>
            </div>
          </form>
        )}
      </Dialog>

      <Dialog
        open={mode === "active"}
        onClose={close}
        size="sm"
        title={user.active ? `Deactivate ${user.name}?` : `Reactivate ${user.name}?`}
        description={
          user.active
            ? "They can no longer sign in, and any open session stops on their next request. You can reactivate them later."
            : "They can sign in again with their current password."
        }
      >
        <form action={activeAction} className="space-y-5">
          <input type="hidden" name="id" value={user.id} />
          <input type="hidden" name="active" value={user.active ? "false" : "true"} />
          {fresh("active", activeState) && !activeState.ok && activeState.message ? <Callout tone="danger">{activeState.message}</Callout> : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={close}>Cancel</Button>
            <Button type="submit" variant={user.active ? "danger" : "primary"} loading={activePending}>
              {user.active ? "Deactivate" : "Reactivate"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
