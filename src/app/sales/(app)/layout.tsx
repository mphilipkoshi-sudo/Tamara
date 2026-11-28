import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { AppShell, type NavItem } from "@/components/shell";
import { ButtonLink, DataAsOf } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getDataAsOf, getLastSync, listOwners } from "@/lib/data";

export const metadata = { title: { default: "Sales", template: "%s · Tamra Sales" } };

const nav: NavItem[] = [
  { href: "/sales", label: "Overview", icon: "overview", exact: true },
  { href: "/sales/pipeline", label: "Pipeline", icon: "pipeline", section: "CRM" },
  { href: "/sales/deals", label: "Deals", icon: "crm", section: "CRM" },
  { href: "/sales/customers", label: "Customers", icon: "accounts", section: "CRM" },
  { href: "/sales/contacts", label: "Contacts", icon: "contacts", section: "CRM" },
  { href: "/sales/targets", label: "Targets", icon: "targets", section: "Performance" },
];

export default async function SalesLayout({ children }: { children: ReactNode }) {
  const user = await requireUser(["sales", "ceo"]);
  const [asOf, sync, owners] = await Promise.all([getDataAsOf(), getLastSync(user), listOwners(user)]);
  const me = user.ownerId ? owners.find((o) => o.id === user.ownerId) : undefined;
  const role =
    user.role === "ceo" ? "Chief Executive · preview" : user.ownerId ? `Account manager${me?.team ? ` · ${me.team}` : ""}` : "Head of Sales";

  return (
    <AppShell
      portal="sales"
      nav={nav}
      user={{ name: user.name, role, email: user.email }}
      dataAsOf={<DataAsOf asOf={asOf} syncedAt={sync?.finishedAt ?? null} />}
      logoutAction={`/api/auth/logout?portal=${user.portal}`}
      topBarActions={
        user.role === "ceo" ? (
          <span className="hidden md:block">
            <ButtonLink href="/ceo" size="sm" variant="ghost" leadingIcon={<ArrowLeft className="size-4" />}>
              Executive view
            </ButtonLink>
          </span>
        ) : null
      }
    >
      {/* Contain horizontal overflow from chart sr-only data tables (an sr-only <table> ignores width:1px).
          The clip margin keeps card shadows visible. Remove once the chart wrappers fix it. */}
      <div className="overflow-x-clip [overflow-clip-margin:12px]">{children}</div>
    </AppShell>
  );
}
