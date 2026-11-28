import "server-only";

import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { SessionUser } from "@/lib/contracts";
import {
  getCrmSummary,
  getDealsByOwner,
  getErpSummary,
  getFinanceSummary,
  getMarketingByCampaign,
  getMarketingByChannel,
  getMarketingSummary,
  getOverdueByCustomer,
  getPayrollSummary,
  getPipelineByStage,
  getPnlByMonth,
  getPnlTotals,
  getReceivablesSummary,
  getTargetsSummary,
  getTargetsVsActual,
  getDataAsOf,
} from "@/lib/data";
import { DEFAULT_SQL_ROWS, MAX_SQL_ROWS } from "./sql-guard";
import { runReadOnlySql, SqlToolError } from "./sql-exec";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");
const isoMonth = z.string().regex(/^\d{4}-\d{2}$/, "YYYY-MM");
const ownerId = z.string().regex(/^OWN-\d{3}$/, "owner id like OWN-101");

export const TOOL_INPUTS = {
  run_sql: z
    .object({
      sql: z.string().min(1).max(8000),
      purpose: z.string().min(1).max(200),
      max_rows: z.number().int().min(1).max(MAX_SQL_ROWS).optional(),
    })
    .strict(),
  get_business_overview: z.object({}).strict(),
  get_receivables: z.object({ top_customers: z.number().int().min(1).max(50).optional() }).strict(),
  get_pipeline: z.object({ owner_id: ownerId.optional(), from: isoDate.optional(), to: isoDate.optional() }).strict(),
  get_targets_vs_actual: z
    .object({ year: z.number().int().min(2025).max(2030).optional(), owner_id: ownerId.optional(), month: isoMonth.optional() })
    .strict(),
  get_pnl: z.object({ from_month: isoMonth.optional(), to_month: isoMonth.optional() }).strict(),
  get_marketing_performance: z
    .object({
      from: isoDate.optional(),
      to: isoDate.optional(),
      channel: z.enum(["google", "meta", "linkedin"]).optional(),
    })
    .strict(),
} as const;

export type ToolName = keyof typeof TOOL_INPUTS;

/** Tool definitions sent to the model. Kept in a fixed order so the prompt prefix caches. */
export const CHAT_TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: "run_sql",
    description:
      "Run ONE read-only SQLite SELECT (or WITH ... SELECT) against the business snapshot tables described in the " +
      "system prompt and get the rows back as JSON. Use for any question the other tools do not answer directly. " +
      "Aggregate in SQL. No comments, no parameters, one statement. At most 500 rows are returned (default 200); " +
      "the result says if it was truncated. Queries over 5 seconds are stopped.",
    input_schema: {
      type: "object",
      properties: {
        sql: { type: "string", description: "The SELECT statement." },
        purpose: {
          type: "string",
          description: "Plain-English description of what this query computes, shown to the CEO (e.g. 'Overdue AR by customer').",
        },
        max_rows: { type: "integer", description: `Row cap, 1-${MAX_SQL_ROWS}. Default ${DEFAULT_SQL_ROWS}.` },
      },
      required: ["sql", "purpose"],
      additionalProperties: false,
    },
    eager_input_streaming: true,
  },
  {
    name: "get_business_overview",
    description:
      "Headline KPIs across the company as of data_as_of: finance (current and previous month P&L, YTD revenue / gross " +
      "profit / net profit, AR outstanding and overdue, DSO, payables), CRM (open pipeline, all-time won/lost, win rate), " +
      "ERP (open orders, waiting-stock orders, late open orders, inventory value, low-stock SKUs, open POs), marketing " +
      "totals (all-time spend, leads, CPL, ROAS) and payroll (headcount, monthly cost).",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
    eager_input_streaming: true,
  },
  {
    name: "get_receivables",
    description:
      "Accounts receivable as of data_as_of: outstanding and overdue totals and counts, the aging buckets (current, " +
      "0-30 = 1 to 30 days past due, 31-60, 61-90, 90+), and overdue amount by customer (largest first).",
    input_schema: {
      type: "object",
      properties: { top_customers: { type: "integer", description: "How many customers to list (1-50, default 20)." } },
      additionalProperties: false,
    },
    eager_input_streaming: true,
  },
  {
    name: "get_pipeline",
    description:
      "CRM deal pipeline: count and amount per stage (all 7 stages), the CRM summary (open pipeline, won, lost, win rate, " +
      "average won deal) and performance by account manager. from/to filter close_date, so they only affect won/lost " +
      "figures; open pipeline is always the current snapshot.",
    input_schema: {
      type: "object",
      properties: {
        owner_id: { type: "string", description: "Optional account manager id, e.g. OWN-101." },
        from: { type: "string", description: "Optional close_date from, YYYY-MM-DD (inclusive)." },
        to: { type: "string", description: "Optional close_date to, YYYY-MM-DD (inclusive)." },
      },
      additionalProperties: false,
    },
    eager_input_streaming: true,
  },
  {
    name: "get_targets_vs_actual",
    description:
      "Sales targets vs actual closed-won per account manager: YTD and current-month target, actual and attainment, " +
      "sorted by YTD attainment, plus team totals. Pass month (YYYY-MM) to also get that month's row per owner.",
    input_schema: {
      type: "object",
      properties: {
        year: { type: "integer", description: "Target year, default 2026." },
        owner_id: { type: "string", description: "Optional account manager id." },
        month: { type: "string", description: "Optional month YYYY-MM for per-owner monthly rows." },
      },
      additionalProperties: false,
    },
    eager_input_streaming: true,
  },
  {
    name: "get_pnl",
    description:
      "The official monthly P&L (revenue, cost of sales, gross profit, salaries, rent, marketing, other opex, net profit, " +
      "margins) for a month range, plus the totals over that range. Covers 2025-06 to the current month (month to date).",
    input_schema: {
      type: "object",
      properties: {
        from_month: { type: "string", description: "YYYY-MM inclusive." },
        to_month: { type: "string", description: "YYYY-MM inclusive." },
      },
      additionalProperties: false,
    },
    eager_input_streaming: true,
  },
  {
    name: "get_marketing_performance",
    description:
      "Marketing performance per campaign and per channel: spend, impressions, clicks, leads, CTR, CPC, CPL, CRM contacts " +
      "and deals, won deals, attributed CRM revenue and ROAS. from/to filter the insight date for spend and the close " +
      "date for attributed revenue.",
    input_schema: {
      type: "object",
      properties: {
        from: { type: "string", description: "YYYY-MM-DD inclusive." },
        to: { type: "string", description: "YYYY-MM-DD inclusive." },
        channel: { type: "string", enum: ["google", "meta", "linkedin"] },
      },
      additionalProperties: false,
    },
    eager_input_streaming: true,
  },
];

export interface ToolRun {
  ok: boolean;
  /** JSON text returned to the model. */
  content: string;
  rowCount: number;
  truncated: boolean;
  ms: number;
  error?: string;
  sql?: string;
}

export function isToolName(name: string): name is ToolName {
  return Object.prototype.hasOwnProperty.call(TOOL_INPUTS, name);
}

/** Human label for the progress trace. */
export function toolLabel(name: string, input: unknown): string {
  const i = (input ?? {}) as Record<string, unknown>;
  switch (name) {
    case "run_sql":
      return typeof i.purpose === "string" && i.purpose ? i.purpose : "Custom query";
    case "get_business_overview":
      return "Company KPI overview";
    case "get_receivables":
      return "Receivables and aging";
    case "get_pipeline":
      return `Pipeline${i.owner_id ? ` for ${i.owner_id}` : ""}${periodLabel(i.from, i.to)}`;
    case "get_targets_vs_actual":
      return `Targets vs actual${i.owner_id ? ` for ${i.owner_id}` : ""}${i.month ? ` (${i.month})` : ""}`;
    case "get_pnl":
      return `Profit and loss${periodLabel(i.from_month, i.to_month)}`;
    case "get_marketing_performance":
      return `Marketing performance${i.channel ? ` (${i.channel})` : ""}${periodLabel(i.from, i.to)}`;
    default:
      return name;
  }
}

function periodLabel(from: unknown, to: unknown): string {
  if (!from && !to) return "";
  return ` ${from ?? "start"} to ${to ?? "as-of"}`;
}

function countRows(v: unknown): number {
  if (Array.isArray(v)) return v.length;
  if (v && typeof v === "object") {
    let total = 0;
    let arrays = 0;
    for (const x of Object.values(v)) {
      if (Array.isArray(x)) {
        total += x.length;
        arrays++;
      }
    }
    return arrays ? total : 1;
  }
  return v == null ? 0 : 1;
}

/** Validate and execute one tool call for `user`. Never throws: failures come back as an error result for the model. */
export async function executeTool(user: SessionUser, name: string, input: unknown): Promise<ToolRun> {
  const t0 = Date.now();
  const fail = (error: string, extra: Partial<ToolRun> = {}): ToolRun => ({
    ok: false,
    content: JSON.stringify({ error }),
    rowCount: 0,
    truncated: false,
    ms: Date.now() - t0,
    error,
    ...extra,
  });
  if (!isToolName(name)) return fail(`Unknown tool "${name}".`);
  const parsed = TOOL_INPUTS[name].safeParse(input ?? {});
  if (!parsed.success) {
    return fail(`Invalid input: ${parsed.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ")}`);
  }
  const args = parsed.data as Record<string, unknown>;

  try {
    if (name === "run_sql") {
      const a = args as z.infer<(typeof TOOL_INPUTS)["run_sql"]>;
      const r = await runReadOnlySql(user, a.sql, { maxRows: a.max_rows });
      const content = JSON.stringify({
        columns: r.columns,
        rows: r.rows,
        row_count: r.rowCount,
        truncated: r.truncated,
        ...(r.truncated ? { note: `Only the first ${r.limit} rows are shown; aggregate or filter to see everything.` } : {}),
      });
      return { ok: true, content, rowCount: r.rowCount, truncated: r.truncated, ms: Date.now() - t0, sql: r.sql };
    }

    const data = await runHighLevel(user, name, args);
    const asOf = await getDataAsOf();
    return {
      ok: true,
      content: JSON.stringify({ data_as_of: asOf, money: "AED", ratios: "fractions (0.3373 = 33.73%)", result: data }),
      rowCount: countRows(data),
      truncated: false,
      ms: Date.now() - t0,
    };
  } catch (e) {
    const sql = name === "run_sql" ? String((args as { sql?: string }).sql ?? "") : undefined;
    if (e instanceof SqlToolError) return fail(e.message, { sql });
    const msg = e instanceof Error ? e.message : String(e);
    return fail(`Tool failed: ${msg}`, { sql });
  }
}

async function runHighLevel(user: SessionUser, name: Exclude<ToolName, "run_sql">, a: Record<string, unknown>): Promise<unknown> {
  switch (name) {
    case "get_business_overview": {
      const [finance, crm, erp, marketing, payroll] = await Promise.all([
        getFinanceSummary(user),
        getCrmSummary(user),
        getErpSummary(user),
        getMarketingSummary(user),
        getPayrollSummary(user),
      ]);
      return {
        finance,
        crm_all_time: crm,
        erp,
        marketing_all_time: marketing,
        payroll: { headcount: payroll.headcount, monthlyTotalAed: payroll.monthlyTotalAed, annualTotalAed: payroll.annualTotalAed },
      };
    }
    case "get_receivables": {
      const [summary, byCustomer] = await Promise.all([
        getReceivablesSummary(user),
        getOverdueByCustomer(user, { limit: (a.top_customers as number | undefined) ?? 20 }),
      ]);
      return { summary, overdue_by_customer: byCustomer };
    }
    case "get_pipeline": {
      const f = { ownerId: a.owner_id as string | undefined, from: a.from as string | undefined, to: a.to as string | undefined };
      const [stages, summary, byOwner] = await Promise.all([
        getPipelineByStage(user, f),
        getCrmSummary(user, f),
        getDealsByOwner(user, f),
      ]);
      return { filter: f, summary, stages, by_owner: byOwner };
    }
    case "get_targets_vs_actual": {
      const f = { year: a.year as number | undefined, ownerId: a.owner_id as string | undefined };
      const summary = await getTargetsSummary(user, f);
      if (!a.month) return { summary };
      const rows = (await getTargetsVsActual(user, f)).filter((r) => r.month === a.month);
      return { summary, month_rows: rows };
    }
    case "get_pnl": {
      const f = { fromMonth: a.from_month as string | undefined, toMonth: a.to_month as string | undefined };
      const [months, totals] = await Promise.all([getPnlByMonth(user, f), getPnlTotals(user, f)]);
      return { months, totals };
    }
    case "get_marketing_performance": {
      const f = { from: a.from as string | undefined, to: a.to as string | undefined, channel: a.channel as string | undefined };
      const [campaigns, channels] = await Promise.all([
        getMarketingByCampaign(user, f),
        getMarketingByChannel(user, { from: f.from, to: f.to }),
      ]);
      return { filter: f, by_channel: f.channel ? channels.filter((c) => c.channel === f.channel) : channels, by_campaign: campaigns };
    }
  }
}
