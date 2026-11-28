import "server-only";

import { and, desc, eq, gt } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import type { BatchItem } from "drizzle-orm/batch";
import { getDb, type Db } from "@/lib/db/client";
import * as S from "@/lib/db/schema";
import { tamra, getRequestCount } from "@/lib/tamra/client";
import * as X from "./transform";

export interface SyncResult {
  runId: number;
  status: "success" | "failed" | "skipped";
  dataAsOf: string | null;
  counts: Record<string, number>;
  apiRequests: number;
  durationMs: number;
  error?: string;
}

export interface SyncOptions {
  trigger?: "cli" | "cron" | "manual";
  /** Log progress lines (CLI). */
  log?: (msg: string) => void;
  /** Skip if another run started less than this many minutes ago and is still "running". Default 15. */
  lockMinutes?: number;
}

function dedupe<T>(rows: T[], key: (r: T) => string): T[] {
  const m = new Map<string, T>();
  for (const r of rows) m.set(key(r), r);
  return [...m.values()];
}

// SQLite allows 32766 bound params per statement; stay well below.
const MAX_PARAMS = 8000;

function insertChunks<TTable extends SQLiteTable>(db: Db, table: TTable, rows: TTable["$inferInsert"][]): BatchItem<"sqlite">[] {
  if (rows.length === 0) return [];
  const cols = Object.keys(rows[0] as object).length || 1;
  const size = Math.max(1, Math.floor(MAX_PARAMS / cols));
  const out: BatchItem<"sqlite">[] = [];
  for (let i = 0; i < rows.length; i += size) {
    out.push(db.insert(table).values(rows.slice(i, i + size)) as unknown as BatchItem<"sqlite">);
  }
  return out;
}

/**
 * Full sync of all six systems.
 *
 * 1. Writes a `sync_runs` row with status "running".
 * 2. Fetches EVERYTHING into memory first (no DB writes while the API is being read).
 * 3. Replaces every snapshot table in ONE atomic libSQL batch (a single transaction):
 *    DELETE + INSERT for each table, plus marking the run "success". If anything fails,
 *    the batch rolls back and readers keep seeing the previous complete snapshot.
 * Users and audit_events are never touched.
 */
export async function runFullSync(opts: SyncOptions = {}): Promise<SyncResult> {
  const log = opts.log ?? (() => {});
  const t0 = Date.now();
  const req0 = getRequestCount();
  const db = await getDb();

  // Simple lock: refuse to overlap with a recent running sync.
  const lockSince = new Date(Date.now() - (opts.lockMinutes ?? 15) * 60_000).toISOString();
  const running = await db
    .select({ id: S.syncRuns.id })
    .from(S.syncRuns)
    .where(and(eq(S.syncRuns.status, "running"), gt(S.syncRuns.startedAt, lockSince)))
    .limit(1);
  if (running.length) {
    return { runId: running[0].id, status: "skipped", dataAsOf: null, counts: {}, apiRequests: 0, durationMs: 0, error: "another sync is running" };
  }

  const [run] = await db
    .insert(S.syncRuns)
    .values({ startedAt: new Date().toISOString(), status: "running", trigger: opts.trigger ?? "manual" })
    .returning({ id: S.syncRuns.id });

  try {
    const health = await tamra.health();
    log(`health ok, data_as_of=${health.data_as_of}`);

    const step = async <R>(name: string, fn: () => Promise<R>): Promise<R> => {
      const r = await fn();
      log(`fetched ${name}${Array.isArray(r) ? ` (${r.length})` : ""} [${getRequestCount() - req0} requests, ${((Date.now() - t0) / 1000).toFixed(1)}s]`);
      return r;
    };

    // Four independent lanes share one rate limiter (see tamra/client.ts).
    const [crm, erp, fin, mkt] = await Promise.all([
      (async () => ({
        owners: await step("owners", tamra.crm.owners),
        companies: await step("companies", tamra.crm.companies),
        deals: await step("deals", () => tamra.crm.deals()),
        contacts: await step("contacts", tamra.crm.contacts),
      }))(),
      (async () => ({
        products: await step("products", tamra.erp.products),
        salesOrders: await step("sales_orders", () => tamra.erp.salesOrders()),
        purchaseOrders: await step("purchase_orders", tamra.erp.purchaseOrders),
        suppliers: await step("suppliers", tamra.erp.suppliers),
        customers: await step("erp_customers", tamra.erp.customers),
      }))(),
      (async () => ({
        invoices: await step("invoices", () => tamra.finance.invoices()),
        payments: await step("payments", tamra.finance.payments),
        bills: await step("bills", tamra.finance.bills),
        pnl: await step("pnl", () => tamra.finance.profitAndLoss()),
        employees: await step("employees", tamra.finance.employees),
      }))(),
      (async () => {
        const campaigns = await step("campaigns", tamra.marketing.campaigns);
        const insights = await step("insights", tamra.marketing.insightsDaily);
        const targets = await step("targets", tamra.sheets.targets);
        const channels = await step("teams_channels", tamra.teams.channels);
        const messages: { channelId: string; msgs: Awaited<ReturnType<typeof tamra.teams.messages>> }[] = [];
        for (const c of channels) messages.push({ channelId: c.id, msgs: await step(`messages ${c.id}`, () => tamra.teams.messages(c.id)) });
        return { campaigns, insights, targets, channels, messages };
      })(),
    ]);

    // ---- transform ----
    const so = erp.salesOrders.map(X.salesOrderRows);
    const po = erp.purchaseOrders.map(X.purchaseOrderRows);
    const rows = {
      owners: dedupe(crm.owners.map(X.ownerRow), (r) => r.id),
      companies: dedupe(crm.companies.map(X.companyRow), (r) => r.id),
      contacts: dedupe(crm.contacts.map(X.contactRow), (r) => r.id),
      deals: dedupe(crm.deals.map(X.dealRow), (r) => r.id),
      products: dedupe(erp.products.map(X.productRow), (r) => r.sku),
      sales_orders: dedupe(so.map((s) => s.order), (r) => r.id),
      sales_order_lines: dedupe(so.flatMap((s) => s.lines), (r) => `${r.orderId}#${r.lineNo}`),
      purchase_orders: dedupe(po.map((p) => p.order), (r) => r.id),
      purchase_order_lines: dedupe(po.flatMap((p) => p.lines), (r) => `${r.orderId}#${r.lineNo}`),
      suppliers: dedupe(erp.suppliers.map(X.supplierRow), (r) => r.id),
      erp_customers: dedupe(erp.customers.map(X.erpCustomerRow), (r) => r.id),
      invoices: dedupe(fin.invoices.map(X.invoiceRow), (r) => r.id),
      payments: dedupe(fin.payments.map(X.paymentRow), (r) => r.id),
      bills: dedupe(fin.bills.map(X.billRow), (r) => r.id),
      pnl_months: dedupe(fin.pnl.map(X.pnlRow), (r) => r.month),
      employees: dedupe(fin.employees.map(X.employeeRow), (r) => r.id),
      campaigns: dedupe(mkt.campaigns.map(X.campaignRow), (r) => r.id),
      campaign_insights: dedupe(mkt.insights.map(X.insightRow), (r) => `${r.campaignId}#${r.date}`),
      sales_targets: dedupe(X.targetRows(mkt.targets), (r) => `${r.ownerId}#${r.month}`),
      teams_channels: dedupe(mkt.channels.map(X.channelRow), (r) => r.id),
      teams_messages: dedupe(
        mkt.messages.flatMap((c) => c.msgs.map((m) => X.messageRow(m, c.channelId))),
        (r) => r.id,
      ),
    };

    // Guard against wiping good data with an obviously broken fetch.
    for (const k of ["deals", "companies", "invoices", "sales_orders", "products"] as const) {
      if (rows[k].length === 0) throw new Error(`refusing to replace snapshot: ${k} came back empty`);
    }

    const counts = Object.fromEntries(Object.entries(rows).map(([k, v]) => [k, v.length]));
    const apiRequests = getRequestCount() - req0;

    // ---- atomic replace ----
    const tables: [SQLiteTable, unknown[]][] = [
      [S.owners, rows.owners],
      [S.companies, rows.companies],
      [S.contacts, rows.contacts],
      [S.deals, rows.deals],
      [S.products, rows.products],
      [S.salesOrders, rows.sales_orders],
      [S.salesOrderLines, rows.sales_order_lines],
      [S.purchaseOrders, rows.purchase_orders],
      [S.purchaseOrderLines, rows.purchase_order_lines],
      [S.suppliers, rows.suppliers],
      [S.erpCustomers, rows.erp_customers],
      [S.invoices, rows.invoices],
      [S.payments, rows.payments],
      [S.bills, rows.bills],
      [S.pnlMonths, rows.pnl_months],
      [S.employees, rows.employees],
      [S.campaigns, rows.campaigns],
      [S.campaignInsights, rows.campaign_insights],
      [S.salesTargets, rows.sales_targets],
      [S.teamsChannels, rows.teams_channels],
      [S.teamsMessages, rows.teams_messages],
    ];
    const stmts: BatchItem<"sqlite">[] = [];
    for (const [table, data] of tables) {
      stmts.push(db.delete(table) as unknown as BatchItem<"sqlite">);
      stmts.push(...insertChunks(db, table, data as SQLiteTable["$inferInsert"][]));
    }
    stmts.push(
      db
        .update(S.syncRuns)
        .set({ status: "success", finishedAt: new Date().toISOString(), counts, dataAsOf: health.data_as_of, apiRequests })
        .where(eq(S.syncRuns.id, run.id)) as unknown as BatchItem<"sqlite">,
      db.insert(S.auditEvents).values({
        at: new Date().toISOString(),
        userId: null,
        type: "sync",
        detail: { runId: run.id, trigger: opts.trigger ?? "manual", status: "success", dataAsOf: health.data_as_of, apiRequests },
      }) as unknown as BatchItem<"sqlite">,
    );
    log(`writing ${stmts.length} statements in one transaction`);
    await db.batch(stmts as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]);

    const durationMs = Date.now() - t0;
    log(`sync ${run.id} done in ${(durationMs / 1000).toFixed(1)}s, ${apiRequests} API requests`);
    return { runId: run.id, status: "success", dataAsOf: health.data_as_of, counts, apiRequests, durationMs };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db
      .update(S.syncRuns)
      .set({ status: "failed", finishedAt: new Date().toISOString(), error: message.slice(0, 2000), apiRequests: getRequestCount() - req0 })
      .where(eq(S.syncRuns.id, run.id))
      .catch(() => {});
    await db
      .insert(S.auditEvents)
      .values({ at: new Date().toISOString(), userId: null, type: "sync", detail: { runId: run.id, trigger: opts.trigger ?? "manual", status: "failed", error: message.slice(0, 500) } })
      .catch(() => {});
    return {
      runId: run.id,
      status: "failed",
      dataAsOf: null,
      counts: {},
      apiRequests: getRequestCount() - req0,
      durationMs: Date.now() - t0,
      error: message,
    };
  }
}

/** Latest sync_runs rows, newest first (for ops/debug views). */
export async function recentSyncRuns(limit = 10) {
  const db = await getDb();
  return db.select().from(S.syncRuns).orderBy(desc(S.syncRuns.id)).limit(limit);
}
