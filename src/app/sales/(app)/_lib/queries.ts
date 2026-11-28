import "server-only";

// Sales-lane queries the shared query layer (src/lib/data) does not provide: company profile, contact detail and a
// paged contact list. Same rules as @/lib/data: user first, assertAccess("crm") before any query, and the owner
// policy (effectiveOwnerId) is respected so flipping RESTRICT_ACCOUNT_MANAGERS_TO_OWN_RECORDS also pins these.
// Only the CRM tables are read here: no finance / ERP / marketing spend.

import { and, asc, eq, like, or, sql, type SQL } from "drizzle-orm";
import { assertAccess, type SessionUser } from "@/lib/contracts";
import { effectiveOwnerId } from "@/lib/data/_shared";
import { getDb } from "@/lib/db";
import { companies, contacts, deals, owners } from "@/lib/db/schema";

const r2 = (v: unknown) => Math.round((Number(v) || 0) * 100) / 100;
const num = (v: unknown) => Number(v) || 0;

export interface CompanyProfile {
  id: string;
  name: string;
  industry: string | null;
  city: string | null;
  country: string | null;
  size: string | null;
  lifecycle: string | null;
  createdAt: string | null;
  ownerId: string | null;
  ownerName: string | null;
  dealCount: number;
  openCount: number;
  openAmount: number;
  wonCount: number;
  wonAmount: number;
  lostCount: number;
  lostAmount: number;
  firstWonDate: string | null;
  lastWonDate: string | null;
  contactCount: number;
}

/** One company with its all-time deal history totals, or null (also null when the owner policy hides it). */
export async function getCompanyProfile(user: SessionUser, id: string): Promise<CompanyProfile | null> {
  assertAccess(user, "crm");
  const db = await getDb();
  const owner = effectiveOwnerId(user);
  const [c] = await db
    .select({
      id: companies.id,
      name: companies.name,
      industry: companies.industry,
      city: companies.city,
      country: companies.country,
      size: companies.size,
      lifecycle: companies.lifecycle,
      createdAt: companies.createdAt,
      ownerId: companies.ownerId,
      ownerName: owners.name,
    })
    .from(companies)
    .leftJoin(owners, eq(owners.id, companies.ownerId))
    .where(and(eq(companies.id, id), owner ? eq(companies.ownerId, owner) : undefined))
    .limit(1);
  if (!c) return null;
  const dealOwner = owner ? [eq(deals.ownerId, owner)] : [];
  const [agg] = await db
    .select({
      dealCount: sql<number>`count(*)`,
      openCount: sql<number>`coalesce(sum(case when ${deals.isOpen} = 1 then 1 else 0 end), 0)`,
      openAmount: sql<number>`coalesce(sum(case when ${deals.isOpen} = 1 then ${deals.amount} end), 0)`,
      wonCount: sql<number>`coalesce(sum(case when ${deals.dealStage} = 'closedwon' then 1 else 0 end), 0)`,
      wonAmount: sql<number>`coalesce(sum(case when ${deals.dealStage} = 'closedwon' then ${deals.amount} end), 0)`,
      lostCount: sql<number>`coalesce(sum(case when ${deals.dealStage} = 'closedlost' then 1 else 0 end), 0)`,
      lostAmount: sql<number>`coalesce(sum(case when ${deals.dealStage} = 'closedlost' then ${deals.amount} end), 0)`,
      firstWon: sql<string | null>`min(case when ${deals.dealStage} = 'closedwon' then ${deals.closeDate} end)`,
      lastWon: sql<string | null>`max(case when ${deals.dealStage} = 'closedwon' then ${deals.closeDate} end)`,
    })
    .from(deals)
    .where(and(eq(deals.companyId, id), ...dealOwner));
  const [cc] = await db
    .select({ n: sql<number>`count(*)` })
    .from(contacts)
    .where(and(eq(contacts.companyId, id), owner ? eq(contacts.ownerId, owner) : undefined));
  return {
    ...c,
    dealCount: num(agg?.dealCount),
    openCount: num(agg?.openCount),
    openAmount: r2(agg?.openAmount),
    wonCount: num(agg?.wonCount),
    wonAmount: r2(agg?.wonAmount),
    lostCount: num(agg?.lostCount),
    lostAmount: r2(agg?.lostAmount),
    firstWonDate: agg?.firstWon ?? null,
    lastWonDate: agg?.lastWon ?? null,
    contactCount: num(cc?.n),
  };
}

export interface ContactRow {
  id: string;
  name: string;
  email: string | null;
  jobTitle: string | null;
  companyId: string | null;
  companyName: string | null;
  ownerId: string | null;
  ownerName: string | null;
  lifecycleStage: string | null;
  leadSource: string | null;
  campaignId: string | null;
  createdAt: string | null;
}

const contactSelect = {
  id: contacts.id,
  firstName: contacts.firstName,
  lastName: contacts.lastName,
  email: contacts.email,
  jobTitle: contacts.jobTitle,
  companyId: contacts.companyId,
  companyName: companies.name,
  ownerId: contacts.ownerId,
  ownerName: owners.name,
  lifecycleStage: contacts.lifecycleStage,
  leadSource: contacts.leadSource,
  campaignId: contacts.campaignId,
  createdAt: contacts.createdAt,
};

type RawContact = { firstName: string | null; lastName: string | null } & Omit<ContactRow, "name">;
const toContact = ({ firstName, lastName, ...r }: RawContact): ContactRow => ({
  ...r,
  name: [firstName, lastName].filter(Boolean).join(" ") || r.id,
});

/** One contact (or null). */
export async function getContact(user: SessionUser, id: string): Promise<ContactRow | null> {
  assertAccess(user, "crm");
  const db = await getDb();
  const owner = effectiveOwnerId(user);
  const rows = await db
    .select(contactSelect)
    .from(contacts)
    .leftJoin(companies, eq(companies.id, contacts.companyId))
    .leftJoin(owners, eq(owners.id, contacts.ownerId))
    .where(and(eq(contacts.id, id), owner ? eq(contacts.ownerId, owner) : undefined))
    .limit(1);
  return rows[0] ? toContact(rows[0]) : null;
}

export interface ContactListFilter {
  ownerId?: string;
  companyId?: string;
  leadSource?: string;
  lifecycleStage?: string;
  campaignId?: string;
  /** substring on first/last name, email or company name */
  search?: string;
  /** inclusive, on created_at date */
  from?: string | null;
  to?: string | null;
  page?: number;
  pageSize?: number;
}

export interface ContactPage {
  rows: ContactRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

/** Paged contacts, newest first. */
export async function listContacts(user: SessionUser, f: ContactListFilter = {}): Promise<ContactPage> {
  assertAccess(user, "crm");
  const db = await getDb();
  const pageSize = Math.min(100, Math.max(1, Math.floor(f.pageSize ?? 25)));
  const page = Math.max(1, Math.floor(f.page ?? 1));
  const c: SQL[] = [];
  const owner = effectiveOwnerId(user, f.ownerId);
  if (owner) c.push(eq(contacts.ownerId, owner));
  if (f.companyId) c.push(eq(contacts.companyId, f.companyId));
  if (f.leadSource) c.push(eq(contacts.leadSource, f.leadSource));
  if (f.lifecycleStage) c.push(eq(contacts.lifecycleStage, f.lifecycleStage));
  if (f.campaignId) c.push(eq(contacts.campaignId, f.campaignId));
  const day = sql`substr(${contacts.createdAt}, 1, 10)`;
  if (f.from && /^\d{4}-\d{2}-\d{2}$/.test(f.from)) c.push(sql`${day} >= ${f.from}`);
  if (f.to && /^\d{4}-\d{2}-\d{2}$/.test(f.to)) c.push(sql`${day} <= ${f.to}`);
  if (f.search?.trim()) {
    const q = `%${f.search.trim().replace(/[%_]/g, "")}%`;
    c.push(
      or(
        like(contacts.firstName, q),
        like(contacts.lastName, q),
        like(contacts.email, q),
        like(companies.name, q),
        like(sql`${contacts.firstName} || ' ' || ${contacts.lastName}`, q),
      )!,
    );
  }
  const where = and(...c);
  const [{ total }] = await db
    .select({ total: sql<number>`count(*)` })
    .from(contacts)
    .leftJoin(companies, eq(companies.id, contacts.companyId))
    .where(where);
  const t = num(total);
  const pageCount = Math.max(1, Math.ceil(t / pageSize));
  const p = Math.min(page, pageCount);
  const rows = await db
    .select(contactSelect)
    .from(contacts)
    .leftJoin(companies, eq(companies.id, contacts.companyId))
    .leftJoin(owners, eq(owners.id, contacts.ownerId))
    .where(where)
    .orderBy(sql`${contacts.createdAt} desc`, asc(contacts.id))
    .limit(pageSize)
    .offset((p - 1) * pageSize);
  return { rows: rows.map(toContact), total: t, page: p, pageSize, pageCount };
}
