"use client";

import { useState } from "react";
import { Field, Input, PasswordInput, Select } from "@/components/ui";

export type OwnerOption = { id: string; name: string; team: string | null };

/** Name, email, role and (for sales) CRM owner link. Used by the create and edit dialogs. */
export function UserFields({
  owners,
  defaults,
  withPassword = false,
  idPrefix,
}: {
  owners: OwnerOption[];
  defaults?: { name?: string; email?: string; role?: "ceo" | "sales"; ownerId?: string | null };
  withPassword?: boolean;
  idPrefix: string;
}) {
  const [role, setRole] = useState<"ceo" | "sales">(defaults?.role ?? "sales");
  const id = (k: string) => `${idPrefix}-${k}`;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Full name" htmlFor={id("name")}>
        <Input id={id("name")} name="name" required maxLength={120} defaultValue={defaults?.name} autoComplete="off" />
      </Field>
      <Field label="Work email" htmlFor={id("email")}>
        <Input id={id("email")} name="email" type="email" required maxLength={254} defaultValue={defaults?.email} autoComplete="off" />
      </Field>
      <Field label="Access" htmlFor={id("role")} hint={role === "ceo" ? "Full access, Executive door only." : "CRM and sales targets, Sales door only."}>
        <Select
          id={id("role")}
          name="role"
          value={role}
          onChange={(e) => setRole(e.target.value === "ceo" ? "ceo" : "sales")}
          options={[
            { value: "sales", label: "Sales team" },
            { value: "ceo", label: "CEO (admin)" },
          ]}
        />
      </Field>
      {role === "sales" ? (
        <Field label="CRM owner" htmlFor={id("owner")} hint="Links the account to an account manager. Leave empty for a Head of Sales who sees every owner.">
          <Select
            id={id("owner")}
            name="ownerId"
            defaultValue={defaults?.ownerId ?? ""}
            placeholder="No owner (sees all)"
            options={owners.map((o) => ({ value: o.id, label: `${o.name} · ${o.id}` }))}
          />
        </Field>
      ) : (
        <div className="hidden sm:block" />
      )}
      {withPassword ? (
        <Field
          label="Password (optional)"
          htmlFor={id("password")}
          hint="Leave empty to generate a strong one. Otherwise 12+ characters with letters and digits."
          className="sm:col-span-2"
        >
          <PasswordInput id={id("password")} name="password" autoComplete="new-password" minLength={12} maxLength={72} />
        </Field>
      ) : null}
    </div>
  );
}
