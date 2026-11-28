import { Eye } from "lucide-react";
import type { ReactNode } from "react";
import { requireUser } from "@/lib/auth";
import { getDataAsOf, getLastSync } from "@/lib/data";
import { AppShell, type NavItem } from "@/components/shell";
import { ButtonLink, DataAsOf } from "@/components/ui";
import { AskLauncher } from "@/components/chat/AskLauncher";
import { isChatConfigured } from "@/lib/chat/config";
import { getAlertReport } from "@/lib/alerts";

export const dynamic = "force-dynamic";

const NAV: NavItem[] = [
  { href: "/ceo", label: "Overview", icon: "overview", exact: true },
  { href: "/ceo/sales", label: "Sales", icon: "crm", section: "Company" },
  { href: "/ceo/finance", label: "Finance", icon: "finance", section: "Company" },
  { href: "/ceo/operations", label: "Operations", icon: "inventory", section: "Company" },
  { href: "/ceo/marketing", label: "Marketing", icon: "marketing", section: "Company" },
  { href: "/ceo/teams", label: "Team chat", icon: "messages", section: "Company" },
  { href: "/ceo/alerts", label: "Alerts", icon: "alerts", section: "Tools" },
  { href: "/ceo/chat", label: "Ask Tamra", icon: "chat", section: "Tools" },
  { href: "/ceo/audit", label: "Audit log", icon: "audit", section: "Admin" },
  { href: "/ceo/users", label: "Users", icon: "users", section: "Admin" },
];

export default async function CeoLayout({ children }: { children: ReactNode }) {
  const user = await requireUser(["ceo"]);
  const [asOf, sync, alerts] = await Promise.all([
    getDataAsOf(),
    getLastSync(user),
    getAlertReport(user).catch(() => null),
  ]);
  const critical = alerts?.counts.bySeverity.critical ?? 0;
  const nav = NAV.map((item) => (item.href === "/ceo/alerts" && critical ? { ...item, badge: critical } : item));
  return (
    <AppShell
      portal="ceo"
      nav={nav}
      user={{ name: user.name, role: "Chief Executive", email: user.email }}
      dataAsOf={<DataAsOf asOf={asOf} syncedAt={sync?.finishedAt ?? null} />}
      logoutAction="/api/auth/logout?portal=ceo"
      topBarActions={
        <span className="hidden md:block">
          <ButtonLink href="/sales" size="sm" variant="ghost" leadingIcon={<Eye className="size-4" />}>
            Sales view
          </ButtonLink>
        </span>
      }
    >
      {/* overflow-x: clip (not hidden) keeps sticky headers working while stopping the charts' visually-hidden
          data tables from widening the page on phones. */}
      <div className="min-w-0 [overflow-x:clip]">{children}</div>
      <AskLauncher asOf={asOf} available={isChatConfigured()} />
    </AppShell>
  );
}
