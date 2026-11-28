// Pure helpers: labels and one-line descriptions for audit events.
import type { AuditEventType } from "@/lib/contracts";
import type { BadgeTone } from "@/components/ui";

export const TYPE_META: Record<AuditEventType, { label: string; tone: BadgeTone }> = {
  login: { label: "Sign-in", tone: "success" },
  login_failed: { label: "Failed sign-in", tone: "danger" },
  logout: { label: "Sign-out", tone: "neutral" },
  chat_question: { label: "Chat question", tone: "brand" },
  export: { label: "Export", tone: "accent" },
  user_created: { label: "User created", tone: "info" },
  user_updated: { label: "User updated", tone: "info" },
  access_denied: { label: "Access denied", tone: "warning" },
  sync: { label: "Data sync", tone: "neutral" },
};

const REASONS: Record<string, string> = {
  unknown_email: "unknown email",
  bad_password: "wrong password",
  inactive: "account deactivated",
  wrong_door: "wrong sign-in door",
  locked: "account temporarily locked",
  ip_throttled: "too many attempts from this IP",
};

const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
const door = (p: unknown) => (p === "ceo" ? "Executive door" : p === "sales" ? "Sales door" : "");

/** Human one-liner for an event's detail. `userName` resolves target user ids for user changes. */
export function describeEvent(
  type: AuditEventType,
  d: Record<string, unknown> | null,
  userName: (id: string) => string | null,
): string {
  if (!d) return "";
  switch (type) {
    case "login":
      return [door(d.portal), str(d.email)].filter(Boolean).join(" · ");
    case "login_failed":
      return [str(d.email), REASONS[str(d.reason)] ?? str(d.reason), door(d.portal)].filter(Boolean).join(" · ");
    case "logout":
      return door(d.portal);
    case "chat_question": {
      const q = str(d.question);
      const extra = [d.outcome ? `outcome ${str(d.outcome)}` : "", typeof d.sqlQueries === "number" ? `${d.sqlQueries} queries` : ""]
        .filter(Boolean)
        .join(", ");
      return q ? `“${q}”${extra ? ` (${extra})` : ""}` : extra;
    }
    case "export": {
      const ds = str(d.dataset);
      const parts = [ds === "summary" ? "Executive summary (print/PDF)" : `${ds} (${str(d.format) || "csv"})`];
      if (typeof d.rows === "number") parts.push(`${d.rows.toLocaleString("en-US")} rows`);
      if (d.from || d.to) parts.push(`${str(d.from) || "start"} to ${str(d.to) || "latest"}`);
      if (d.owner) parts.push(`owner ${str(d.owner)}`);
      return parts.join(" · ");
    }
    case "user_created":
      return [str(d.email), d.role === "ceo" ? "CEO" : d.role === "sales" ? "Sales" : "", d.ownerId ? `CRM owner ${str(d.ownerId)}` : ""]
        .filter(Boolean)
        .join(" · ");
    case "user_updated": {
      const target = d.targetUserId ? (userName(str(d.targetUserId)) ?? str(d.targetUserId)) : "";
      const changes = Array.isArray(d.changes) ? (d.changes as unknown[]).map(str) : [];
      const what = changes.map((c) =>
        c === "active" ? (d.active ? "reactivated" : "deactivated") : c === "password" ? "password reset" : c === "passwordHash" ? "password reset" : `${c} changed`,
      );
      return [target, what.join(", ")].filter(Boolean).join(" · ");
    }
    case "access_denied":
      return [str(d.resource) || "", str(d.dataset), str(d.path), Array.isArray(d.roles) ? `needs ${(d.roles as unknown[]).join("/")}` : ""]
        .filter(Boolean)
        .join(" · ");
    case "sync":
      return [str(d.status), str(d.trigger), d.dataAsOf ? `data as of ${str(d.dataAsOf)}` : ""].filter(Boolean).join(" · ");
    default:
      return JSON.stringify(d).slice(0, 200);
  }
}
