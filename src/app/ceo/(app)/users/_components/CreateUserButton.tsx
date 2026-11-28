"use client";

import { UserPlus } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { Button, Callout, Dialog, useToast } from "@/components/ui";
import { createUserAction, type UserActionState } from "../actions";
import { PasswordReveal } from "./PasswordReveal";
import { UserFields, type OwnerOption } from "./UserFields";

const initial: UserActionState = { ok: false, message: null };

export function CreateUserButton({ owners }: { owners: OwnerOption[] }) {
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  // A result (error or one-time password) is shown until the dialog is closed, then never again.
  const [dismissed, setDismissed] = useState<number | undefined>(undefined);
  const [state, action, pending] = useActionState(createUserAction, initial);
  const { toast } = useToast();
  const fresh = state.nonce !== undefined && state.nonce !== dismissed;
  const showPassword = fresh && state.ok && Boolean(state.password);
  const showError = fresh && !state.ok && Boolean(state.message);

  useEffect(() => {
    if (state.ok && state.nonce && !state.password) {
      toast({ tone: "success", title: "User created", description: state.message ?? undefined });
      setDismissed(state.nonce);
      setOpen(false);
      setFormKey((k) => k + 1);
    }
  }, [state.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  function close() {
    setOpen(false);
    setDismissed(state.nonce);
    setFormKey((k) => k + 1);
  }

  return (
    <>
      <Button leadingIcon={<UserPlus className="size-4" aria-hidden />} onClick={() => setOpen(true)}>
        Add user
      </Button>
      <Dialog
        open={open}
        onClose={close}
        size="lg"
        title={showPassword ? "User created" : "Add a user"}
        description={
          showPassword ? (state.message ?? undefined) : "Sales users sign in at the Sales door; CEO users at the Executive door."
        }
      >
        {showPassword && state.password ? (
          <div className="space-y-5">
            <PasswordReveal email={state.email} password={state.password} />
            <div className="flex justify-end">
              <Button onClick={close}>Done</Button>
            </div>
          </div>
        ) : (
          <form key={formKey} action={action} className="space-y-5">
            {showError ? <Callout tone="danger">{state.message}</Callout> : null}
            <UserFields owners={owners} withPassword idPrefix="new-user" />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={close}>
                Cancel
              </Button>
              <Button type="submit" loading={pending}>
                Create user
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </>
  );
}
