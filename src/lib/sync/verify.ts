import "server-only";

import { getTableConfig, type SQLiteTable } from "drizzle-orm/sqlite-core";
import type { SessionUser } from "@/lib/contracts";
import { getClient } from "@/lib/db/client";
import * as S from "@/lib/db/schema";
import * as data from "@/lib/data";
import { tamra, fetchAllCrm, fetchAllFinance } from "@/lib/tamra/client";
import type { CrmDeal, FinanceInvoice } from "@/lib/tamra/types";

/**
 * Cross-checks: aggregates computed by our query layer (from the DB) vs totals read directly from the API.
 * ~20 API requests. Run with `npm run sync -- --verify-only` or vitest (src/lib/sync/verify.test.ts).
 */

export interface CheckResult {
  name: string;
  db: number | string;
  api: number | string;
  ok: boolean;
}

const SYSTEM_CEO: SessionUser = { id: "system-verify", email: "system@local", name: "Verifier", role: "ceo", ownerId: null };

const eqNum = (a: number, b: number) => Math.abs(a - b) < 0.005;
const round2 = (x: number) => Math.round(x * 100) / 100;

async function schemaCheck(): Promise<CheckResult> {
  const client = await getClient();
  const tables = (Object.values(S) as unknown[]).filter(
    (v): v is SQLiteTable => typeof v === "object" && v !== null && Symbol.for("drizzle:IsDrizzleTable") in v,
  );
  const problems: string[] = [];
  for (const t of tables) {
    const cfg = getTableConfig(t);
    const res = await client.execute(`PRAGMA table_info(\`${cfg.name}\`)`);
    const live = new Set(res.rows.map((r) => String(r.name)));
    for (const c of cfg.columns) if (!live.has(c.name)) problems.push(`${cfg.name}.${c.name}`);
  }
  return { name: `schema: drizzle columns exist in DB (${tables.length} tables)`, db: problems.join(", ") || "ok", api: "ok", ok: problems.length === 0 };
}

export async function runChecks(): Promise<CheckResult[]> {
  const u = SYSTEM_CEO;
  const out: CheckResult[] = [];
  const push = (name: string, db: number, api: number) => out.push({ name, db, api, ok: eqNum(db, api) });

  out.push(await schemaCheck());

  // 1. deals total (3307)
  const s = await data.getCrmSummary(u);
  push("CRM deals total", s.totalDeals, await tamra.crm.count("deals"));

  // 2. closedwon OWN-102 count (143) and amount
  const own102 = await data.getDealsByOwner(u);
  const o = own102.find((r) => r.ownerId === "OWN-102");
  const apiWon102 = await fetchAllCrm<CrmDeal>("/crm/v3/objects/deals", { dealstage: "closedwon", owner_id: "OWN-102" });
  push("closedwon deals OWN-102 (count)", o?.wonCount ?? -1, apiWon102.length);
  push("closedwon deals OWN-102 (AED)", o?.wonAmount ?? -1, round2(apiWon102.reduce((a, d) => a + (d.properties.amount ?? 0), 0)));

  // 3. pipeline stages: closedlost + each open stage
  const stages = await data.getPipelineByStage(u);
  for (const st of ["closedwon", "closedlost", "contractsent"] as const) {
    push(`deals in stage ${st}`, stages.find((x) => x.stage === st)?.count ?? -1, await tamra.crm.count("deals", { dealstage: st }));
  }

  // 4. contacts / companies
  const leadSources = await data.getContactsByLeadSource(u);
  push("CRM contacts total", leadSources.reduce((a, r) => a + r.contacts, 0), await tamra.crm.count("contacts"));
  push("CRM contacts lead_source=linkedin", leadSources.find((r) => r.leadSource === "linkedin")?.contacts ?? -1, await tamra.crm.count("contacts", { lead_source: "linkedin" }));

  // 5. invoices total (2286), unpaid (178) and AR amount
  const all = await data.listInvoices(u, { status: "all", pageSize: 1 });
  push("invoices total", all.total, await tamra.finance.count("Invoices"));
  const ar = await data.getReceivablesSummary(u);
  const apiUnpaid = await fetchAllFinance<FinanceInvoice>("/finance/api.xro/2.0/Invoices", "Invoices", { Statuses: "AUTHORISED" });
  push("unpaid (AUTHORISED) invoices", ar.outstandingCount, apiUnpaid.length);
  push("AR outstanding AED", ar.outstandingAmount, round2(apiUnpaid.reduce((a, i) => a + i.AmountDue, 0)));
  const asOf = await data.getDataAsOf();
  push(
    "overdue invoices (DueDate < data_as_of)",
    ar.overdueCount,
    apiUnpaid.filter((i) => i.DueDate < asOf).length,
  );

  // 6. ERP sales orders by status
  const st = await data.getOrdersByStatus(u);
  push("sales orders total", st.reduce((a, r) => a + r.count, 0), await tamra.erp.count("sales_orders"));
  push("sales orders waiting_stock", st.find((r) => r.status === "waiting_stock")?.count ?? 0, await tamra.erp.count("sales_orders", { status: "waiting_stock" }));

  // 7. P&L revenue sum and payments count
  const pnl = await data.getPnlTotals(u);
  const apiPnl = await tamra.finance.profitAndLoss();
  push("P&L revenue, all months (AED)", pnl.revenue, round2(apiPnl.reduce((a, r) => a + r.Revenue, 0)));
  push("P&L net profit, all months (AED)", pnl.netProfit, round2(apiPnl.reduce((a, r) => a + r.NetProfit, 0)));
  const coll = await data.getCollectionsByMonth(u);
  push("payments total", coll.reduce((a, r) => a + r.payments, 0), await tamra.finance.count("Payments"));

  // 8. marketing spend: our daily sum vs API campaign-level totals
  const mk = await data.getMarketingSummary(u);
  const apiCamp = await tamra.marketing.insightsByCampaign();
  push("marketing spend all campaigns (AED)", mk.spendAed, round2(apiCamp.reduce((a, r) => a + r.spend_aed, 0)));
  push("marketing leads all campaigns", mk.leads, apiCamp.reduce((a, r) => a + r.leads, 0));

  // 9. targets: OWN-101 2026-01 target as number
  const t = await data.getTargetsVsActual(u, { ownerId: "OWN-101" });
  const sheet = await tamra.sheets.targets();
  const hdr = sheet.values[0];
  const row = sheet.values.find((r) => r[0] === "OWN-101")!;
  push("target OWN-101 2026-01 (AED)", t.find((r) => r.month === "2026-01")?.targetAed ?? -1, Number(row[hdr.indexOf("Target 2026-01")]));

  // 10. closed-won Nov 2026 via API date filter
  const wonNov = await data.getWonLostByMonth(u, { from: "2026-11-01" });
  push(
    "closedwon deals closed since 2026-11-01",
    wonNov.reduce((a, r) => a + r.wonCount, 0),
    await tamra.crm.count("deals", { dealstage: "closedwon", closedate_after: "2026-11-01" }),
  );

  // 11. payroll headcount
  const pay = await data.getPayrollSummary(u);
  push("employees (ACTIVE) headcount", pay.headcount, (await tamra.finance.employees()).filter((e) => e.Status === "ACTIVE").length);

  return out;
}
