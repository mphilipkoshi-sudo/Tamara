// Shared contract between lanes. Change only with the Chief Architect's sign-off.

export type Role = "ceo" | "sales";

/** Business domains. Every data read is checked against these. */
export type Domain = "crm" | "targets" | "erp" | "finance" | "payroll" | "marketing" | "teams";

export const ROLE_DOMAINS: Record<Role, readonly Domain[]> = {
  ceo: ["crm", "targets", "erp", "finance", "payroll", "marketing", "teams"],
  // Sales: CRM only, plus the targets sheet (approved: "Sales vs targets").
  sales: ["crm", "targets"],
};

export function canAccess(role: Role, domain: Domain): boolean {
  return ROLE_DOMAINS[role].includes(domain);
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  /** CRM owner id (OWN-101..OWN-106) for account managers; null for CEO / Head of Sales. */
  ownerId: string | null;
}

export class AccessDeniedError extends Error {
  constructor(public domain: Domain, public role: Role) {
    super(`Role "${role}" may not read domain "${domain}"`);
    this.name = "AccessDeniedError";
  }
}

/** Call at the top of every server-side data function. */
export function assertAccess(user: SessionUser, domain: Domain): void {
  if (!canAccess(user.role, domain)) throw new AccessDeniedError(domain, user.role);
}

export type AuditEventType =
  | "login"
  | "login_failed"
  | "logout"
  | "chat_question"
  | "export"
  | "user_created"
  | "user_updated"
  | "access_denied"
  | "sync";

/** "Today" in the dataset. The data ends 26 Nov 2026; overdue = AUTHORISED and DueDate < this. */
export const DATA_AS_OF_FALLBACK = "2026-11-26";
