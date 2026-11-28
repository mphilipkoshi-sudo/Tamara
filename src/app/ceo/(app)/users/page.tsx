import { ShieldCheck, UserCheck, Users } from "lucide-react";
import { listUsers, requireUser } from "@/lib/auth";
import { listOwners } from "@/lib/data";
import {
  Avatar,
  Badge,
  Card,
  CardHeader,
  KpiGrid,
  PageHeader,
  Stack,
  StatTile,
  StatusBadge,
  Table,
} from "@/components/ui";
import { CreateUserButton } from "./_components/CreateUserButton";
import { UserActions } from "./_components/UserActions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Users · Tamra" };

export default async function UsersPage() {
  const me = await requireUser(["ceo"]);
  const [people, ownerRows] = await Promise.all([listUsers(me), listOwners(me)]);
  const owners = ownerRows.map((o) => ({ id: o.id, name: o.name, team: o.team }));
  const ownerName = new Map(owners.map((o) => [o.id, o.name]));

  const active = people.filter((p) => p.active);
  const ceos = active.filter((p) => p.role === "ceo").length;
  const sales = active.filter((p) => p.role === "sales").length;
  const linked = new Set(active.filter((p) => p.ownerId).map((p) => p.ownerId));
  const unlinkedOwners = owners.filter((o) => !linked.has(o.id));

  const rows = people.map((p) => ({
    id: p.id,
    name: p.name,
    role: p.role === "ceo" ? "CEO" : "Sales",
    owner: p.ownerId ? (ownerName.get(p.ownerId) ?? p.ownerId) : "",
    status: p.active ? "Active" : "Inactive",
    lastLogin: p.lastLoginAt,
    created: p.createdAt,
    actions: "",
    display: {
      name: (
        <span className="flex min-w-0 items-center gap-3">
          <Avatar name={p.name} size="sm" />
          <span className="min-w-0">
            <span className="flex items-center gap-2 truncate font-medium text-ink">
              {p.name}
              {p.id === me.id ? <Badge tone="brand">You</Badge> : null}
            </span>
            <span className="block truncate text-[12px] text-ink-3">{p.email}</span>
          </span>
        </span>
      ),
      role: p.role === "ceo" ? <Badge tone="brand" dot>CEO · Executive door</Badge> : <Badge tone="accent" dot>Sales door</Badge>,
      owner: p.ownerId ? (
        <span className="min-w-0">
          <span className="block truncate text-ink">{ownerName.get(p.ownerId) ?? "Unknown owner"}</span>
          <span className="block font-mono text-[11.5px] text-ink-3">{p.ownerId}</span>
        </span>
      ) : p.role === "sales" ? (
        <span className="text-ink-3">All owners</span>
      ) : (
        <span className="text-ink-3">–</span>
      ),
      status: p.active ? <StatusBadge status="good">Active</StatusBadge> : <StatusBadge status="warning">Inactive</StatusBadge>,
      actions: (
        <UserActions
          user={{ id: p.id, name: p.name, email: p.email, role: p.role, ownerId: p.ownerId, active: p.active }}
          owners={owners}
          isSelf={p.id === me.id}
        />
      ),
    },
  }));

  return (
    <Stack>
      <PageHeader
        eyebrow="Admin"
        title="Users"
        description="Who can sign in, through which door, and which CRM owner each sales account belongs to. Every change is written to the audit log."
        actions={<CreateUserButton owners={owners} />}
      />

      <KpiGrid>
        <StatTile label="Active users" value={active.length} format="number" icon={<Users aria-hidden />}
          hint={`${people.length - active.length} inactive`} />
        <StatTile label="CEO accounts" value={ceos} format="number" icon={<ShieldCheck aria-hidden />} hint="Executive door" />
        <StatTile label="Sales accounts" value={sales} format="number" icon={<UserCheck aria-hidden />} hint="Sales door" />
        <StatTile
          label="Account managers linked"
          value={`${owners.length - unlinkedOwners.length} of ${owners.length}`}
          hint={unlinkedOwners.length ? `No account: ${unlinkedOwners.map((o) => o.name).join(", ")}` : "Every CRM owner has an account"}
        />
      </KpiGrid>

      <Card>
        <CardHeader title="All users" subtitle="CEO accounts first. Deactivated users keep their history." />
        <div className="mt-4">
          <Table
            caption="Users"
            columns={[
              { key: "name", header: "User", strong: true },
              { key: "role", header: "Access", hideBelow: "sm" },
              { key: "owner", header: "CRM owner", hideBelow: "md" },
              { key: "status", header: "Status" },
              { key: "lastLogin", header: "Last sign-in", format: "datetime", hideBelow: "xl" },
              { key: "created", header: "Created", format: "date", hideBelow: "2xl" },
              { key: "actions", header: "", sortable: false, align: "right", width: "8.5rem" },
            ]}
            rows={rows}
            empty={{ title: "No users yet", description: "Add the first account with “Add user”." }}
          />
        </div>
      </Card>
    </Stack>
  );
}
