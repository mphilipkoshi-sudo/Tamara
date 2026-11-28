import "server-only";

import type {
  CrmCompany,
  CrmContact,
  CrmDeal,
  CrmOwner,
  CrmPage,
  ErpCustomer,
  ErpPage,
  ErpProduct,
  ErpPurchaseOrder,
  ErpSalesOrder,
  ErpSupplier,
  FinanceBill,
  FinanceEmployee,
  FinanceInvoice,
  FinancePagination,
  FinancePayment,
  GraphPage,
  Health,
  MarketingCampaign,
  MarketingInsightDaily,
  MarketingPage,
  PnlReport,
  PnlRow,
  SheetValues,
  TeamsChannel,
  TeamsMessage,
} from "./types";

/**
 * Server-only client for the Tamra company APIs.
 *
 * - Sends `Authorization: Bearer ${TAMRA_API_KEY}` (in the dev container the proxy injects the real key).
 * - Rate limit: 120 req/min per key. We read `X-RateLimit-Remaining` / `X-RateLimit-Reset` on every response
 *   and pause before the budget runs out; on 429 we wait `Retry-After` seconds and retry.
 * - Retries transient failures (network errors, 5xx) with exponential backoff.
 * - One paginator per system, because every system pages differently.
 */

export const TAMRA_API_BASE = (process.env.TAMRA_API_BASE || "https://tamra-company-apis-saqr-academy.vercel.app").replace(/\/+$/, "");

export class TamraApiError extends Error {
  constructor(
    public status: number,
    public path: string,
    public code: string | undefined,
    message: string,
  ) {
    super(`Tamra API ${status} on ${path}: ${code ?? ""} ${message}`.trim());
    this.name = "TamraApiError";
  }
}

type Params = Record<string, string | number | boolean | undefined | null>;

const MAX_RETRIES = 5;
/** Keep this many requests in reserve so concurrent callers do not tip us into 429. */
const RESERVE = 4;
const MAX_CONCURRENCY = 4;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---- shared limiter state (per process) ----
const limiter = {
  remaining: Infinity as number,
  resetAt: 0, // epoch ms
  inFlight: 0,
  queue: [] as (() => void)[],
  requests: 0,
};

async function acquire(): Promise<void> {
  if (limiter.inFlight >= MAX_CONCURRENCY) {
    await new Promise<void>((resolve) => limiter.queue.push(resolve));
  }
  limiter.inFlight++;
  // Budget check: if we are about to exhaust the window, wait for it to reset.
  while (limiter.remaining <= RESERVE && Date.now() < limiter.resetAt) {
    await sleep(Math.min(limiter.resetAt - Date.now() + 250, 61_000));
  }
  if (Date.now() >= limiter.resetAt) limiter.remaining = Infinity;
  limiter.remaining--; // optimistic decrement for concurrent callers
}

function release(): void {
  limiter.inFlight--;
  const next = limiter.queue.shift();
  if (next) next();
}

function updateLimiter(res: Response): void {
  const rem = Number(res.headers.get("x-ratelimit-remaining"));
  const reset = Number(res.headers.get("x-ratelimit-reset"));
  if (Number.isFinite(rem) && res.headers.has("x-ratelimit-remaining")) limiter.remaining = rem;
  if (Number.isFinite(reset) && res.headers.has("x-ratelimit-reset")) limiter.resetAt = Date.now() + reset * 1000;
}

export function getRequestCount(): number {
  return limiter.requests;
}

function buildUrl(path: string, params?: Params): string {
  const url = new URL(path.startsWith("http") ? path : `${TAMRA_API_BASE}${path}`);
  // Only ever talk to the configured Tamra host (nextLinks are absolute URLs).
  if (url.origin !== new URL(TAMRA_API_BASE).origin) {
    throw new Error(`Refusing to call non-Tamra host: ${url.origin}`);
  }
  for (const [k, v] of Object.entries(params ?? {})) {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  }
  return url.toString();
}

/** GET a Tamra endpoint and parse JSON, with rate limiting and retries. */
export async function tamraGet<T>(path: string, params?: Params): Promise<T> {
  const url = buildUrl(path, params);
  let attempt = 0;
  for (;;) {
    attempt++;
    await acquire();
    let res: Response;
    try {
      limiter.requests++;
      res = await fetch(url, {
        headers: {
          Authorization: `Bearer ${process.env.TAMRA_API_KEY || process.env.TAMARA_API_KEY || "proxy-injected"}`,
          Accept: "application/json",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(30_000),
      });
    } catch (err) {
      release();
      if (attempt >= MAX_RETRIES) throw err;
      await sleep(500 * 2 ** attempt);
      continue;
    }
    release();
    updateLimiter(res);

    if (res.status === 429) {
      const retryAfter = Number(res.headers.get("retry-after")) || 5;
      limiter.remaining = 0;
      limiter.resetAt = Date.now() + retryAfter * 1000;
      if (attempt >= MAX_RETRIES + 3) throw new TamraApiError(429, path, "rate_limited", "gave up after retries");
      await sleep(retryAfter * 1000 + 250);
      continue;
    }
    if (res.status >= 500) {
      if (attempt >= MAX_RETRIES) throw new TamraApiError(res.status, path, undefined, await res.text().catch(() => ""));
      await sleep(500 * 2 ** attempt);
      continue;
    }
    if (!res.ok) {
      let code: string | undefined;
      let message = "";
      try {
        const body = (await res.json()) as { error?: string; message?: string };
        code = body.error;
        message = body.message ?? "";
      } catch {
        /* non-JSON error */
      }
      throw new TamraApiError(res.status, path, code, message);
    }
    return (await res.json()) as T;
  }
}

// ---------------- paginators ----------------

/** CRM: `limit` (max 100) + `after` from `paging.next.after`. */
export async function fetchAllCrm<T>(path: string, filters?: Params): Promise<T[]> {
  const out: T[] = [];
  let after: string | undefined;
  for (;;) {
    const page = await tamraGet<CrmPage<T>>(path, { ...filters, limit: 100, after });
    out.push(...page.results);
    const next = page.paging?.next?.after;
    if (!next || page.results.length === 0) break;
    after = next;
  }
  return out;
}

/** ERP: `page` (from 1) + `page_size` (max 200); `next` is the next page number or null. */
export async function fetchAllErp<T>(path: string, filters?: Params): Promise<T[]> {
  const out: T[] = [];
  let page: number | null = 1;
  while (page != null) {
    const res: ErpPage<T> = await tamraGet<ErpPage<T>>(path, { ...filters, page, page_size: 200 });
    out.push(...res.results);
    page = res.next && res.results.length > 0 ? res.next : null;
  }
  return out;
}

/** Finance: `page` (from 1), 100 per page; stop at `pagination.pageCount`. */
export async function fetchAllFinance<T>(path: string, key: string, filters?: Params): Promise<T[]> {
  const out: T[] = [];
  let page = 1;
  for (;;) {
    const res = await tamraGet<Record<string, unknown> & { pagination?: FinancePagination }>(path, { ...filters, page });
    const rows = (res[key] as T[] | undefined) ?? [];
    out.push(...rows);
    const pageCount = res.pagination?.pageCount ?? 1;
    if (page >= pageCount || rows.length === 0) break;
    page++;
  }
  return out;
}

/** Marketing: `limit` (max 500) + `after` from `paging.cursors.after`; stop when `paging.next` is missing. */
export async function fetchAllMarketing<T>(path: string, filters?: Params): Promise<T[]> {
  const out: T[] = [];
  let after: string | undefined;
  for (;;) {
    const res = await tamraGet<MarketingPage<T>>(path, { ...filters, limit: 500, after });
    out.push(...res.data);
    const next = res.paging?.cursors?.after;
    if (!res.paging?.next || !next || res.data.length === 0) break;
    after = next;
  }
  return out;
}

/** Teams: `$top` (max 50), then follow `@odata.nextLink` (absolute URL) until missing. */
export async function fetchAllGraph<T>(path: string): Promise<T[]> {
  const out: T[] = [];
  let next: string | undefined = buildUrl(path, { $top: 50 });
  while (next) {
    const res: GraphPage<T> = await tamraGet<GraphPage<T>>(next);
    out.push(...res.value);
    next = res["@odata.nextLink"];
    if (res.value.length === 0) break;
  }
  return out;
}

// ---------------- typed endpoints ----------------

export const tamra = {
  health: () => tamraGet<Health>("/health"),

  crm: {
    owners: async () => (await tamraGet<CrmPage<CrmOwner>>("/crm/v3/owners")).results,
    companies: () => fetchAllCrm<CrmCompany>("/crm/v3/objects/companies"),
    contacts: () => fetchAllCrm<CrmContact>("/crm/v3/objects/contacts"),
    deals: (filters?: Params) => fetchAllCrm<CrmDeal>("/crm/v3/objects/deals", filters),
    /** `total` after filters, one request (used for cross-checks). */
    count: async (type: "companies" | "contacts" | "deals", filters?: Params) =>
      (await tamraGet<CrmPage<unknown>>(`/crm/v3/objects/${type}`, { ...filters, limit: 1 })).total ?? 0,
  },

  erp: {
    products: () => fetchAllErp<ErpProduct>("/erp/api/v1/products"),
    salesOrders: (filters?: Params) => fetchAllErp<ErpSalesOrder>("/erp/api/v1/sales_orders", filters),
    purchaseOrders: () => fetchAllErp<ErpPurchaseOrder>("/erp/api/v1/purchase_orders"),
    suppliers: () => fetchAllErp<ErpSupplier>("/erp/api/v1/suppliers"),
    customers: () => fetchAllErp<ErpCustomer>("/erp/api/v1/customers"),
    count: async (resource: string, filters?: Params) =>
      (await tamraGet<ErpPage<unknown>>(`/erp/api/v1/${resource}`, { ...filters, page_size: 1 })).count,
  },

  finance: {
    invoices: (filters?: Params) => fetchAllFinance<FinanceInvoice>("/finance/api.xro/2.0/Invoices", "Invoices", filters),
    payments: () => fetchAllFinance<FinancePayment>("/finance/api.xro/2.0/Payments", "Payments"),
    bills: () => fetchAllFinance<FinanceBill>("/finance/api.xro/2.0/Bills", "Bills"),
    employees: () => fetchAllFinance<FinanceEmployee>("/finance/api.xro/2.0/Employees", "Employees"),
    profitAndLoss: async (fromDate?: string, toDate?: string): Promise<PnlRow[]> => {
      const res = await tamraGet<PnlReport>("/finance/api.xro/2.0/Reports/ProfitAndLoss", { fromDate, toDate });
      return res.Reports?.[0]?.Rows ?? [];
    },
    count: async (resource: "Invoices" | "Payments" | "Bills" | "Employees", filters?: Params) =>
      (await tamraGet<{ pagination: FinancePagination }>(`/finance/api.xro/2.0/${resource}`, filters)).pagination.itemCount,
  },

  marketing: {
    campaigns: () => fetchAllMarketing<MarketingCampaign>("/marketing/v1/campaigns"),
    insightsDaily: () => fetchAllMarketing<MarketingInsightDaily>("/marketing/v1/insights"),
    insightsByCampaign: () =>
      fetchAllMarketing<MarketingInsightDaily & { date_start: string; date_stop: string }>("/marketing/v1/insights", {
        level: "campaign",
      }),
  },

  sheets: {
    targets: () => tamraGet<SheetValues>("/sheets/v4/spreadsheets/sales-targets-2026/values/Targets"),
  },

  teams: {
    channels: () => fetchAllGraph<TeamsChannel>("/teams/v1.0/teams/tamra/channels"),
    messages: (channelId: string) =>
      fetchAllGraph<TeamsMessage>(`/teams/v1.0/teams/tamra/channels/${encodeURIComponent(channelId)}/messages`),
  },
};
