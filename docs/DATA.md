# Data lane: API client, database, sync, query layer

Owner: Data lane. Everything here is **server-only**. Pages and route handlers import from `@/lib/data` only;
nothing outside the sync touches `@/lib/tamra`.

```
src/lib/tamra/   typed API client (types.ts, client.ts): pagination per system, rate limit, retries
src/lib/db/      schema.ts (Drizzle), ddl.ts (generated DDL), migrate.ts, client.ts (getDb / getClient)
src/lib/sync/    run.ts (runFullSync), transform.ts (API -> rows), verify.ts (+ verify.test.ts)
src/lib/data/    query functions (this document)
scripts/sync.ts  CLI entry;   src/app/api/cron/sync/route.ts  Vercel Cron entry;   vercel.json  daily cron
```

## Running it

| What | Command |
|---|---|
| Full sync into `DATABASE_URL` (default `file:./data/tamra.db`) | `npm run sync` (`"sync": "tsx --conditions=react-server scripts/sync.ts"`) |
| Sync, then cross-check DB against live API totals | `npm run sync -- --verify` |
| Cross-check only | `npm run sync -- --verify-only` |
| Same checks under vitest | `TAMRA_VERIFY=1 npx vitest run src/lib/sync/verify.test.ts` (needs a vitest config with the `@` alias, see below) |
| Cron | `GET /api/cron/sync` with `Authorization: Bearer $CRON_SECRET`; 401 otherwise, 409 if a sync is already running |

- `--conditions=react-server` makes `import "server-only"` a no-op outside Next.js.
- The script loads `.env.local` / `.env` if present. Behind an HTTPS proxy (this dev container) it re-executes itself with
  `NODE_USE_ENV_PROXY=1` so Node's `fetch` uses the proxy (which injects the Tamra key). Running `next dev` here needs that env var too
  if you want to hit the cron route locally.
- A full sync makes about **281 API requests** (contacts alone are 158 pages of 100) and takes about 70 s, mostly
  waiting on the 120 req/min limit. The route exports `maxDuration = 300`.

## Database

libSQL through Drizzle. `DATABASE_URL` (default `file:./data/tamra.db`; a Turso `libsql://` URL in production, since Vercel's filesystem is read-only) and `DATABASE_AUTH_TOKEN`.

**Migrations without a CLI.** `getDb()` lazily runs `migrate()` once per process: every table and index is created
`IF NOT EXISTS` from `src/lib/db/ddl.ts`. Snapshot tables are versioned by `SNAPSHOT_SCHEMA_VERSION` in `migrate.ts`: bump it
and they are dropped and recreated on the next start (run a sync afterwards to refill them). `users` and `audit_events` are never
dropped: add columns to them through `APP_MIGRATIONS` in `migrate.ts`.

**Schema changes.** Edit `schema.ts`, then regenerate `ddl.ts`: `npx drizzle-kit export --sql > /tmp/ddl.sql` and rewrite each
`CREATE TABLE` / `CREATE INDEX` as `... IF NOT EXISTS` into the `DDL` array. The verify run includes a check that every Drizzle
column exists in the live DB.

### Tables

Dates are ISO text (`YYYY-MM-DD`; `*_at` columns are full ISO timestamps). Money is AED in `REAL`; query functions round to fils.
Every snapshot table except line/insight/target tables also has a `raw` JSON column holding the API record as received.

| Table | Key | Typed columns (besides raw) |
|---|---|---|
| owners | id | first_name, last_name, name, email, team, archived |
| companies | id | name, industry, city, country, size, owner_id, lifecycle, created_at |
| contacts | id | first_name, last_name, email, job_title, company_id, owner_id, lifecycle_stage, lead_source, campaign_id, created_at, created_month |
| deals | id | deal_name, amount, currency, deal_stage, pipeline, is_open, close_date, close_month, owner_id, company_id, contact_id, campaign_id, lost_reason, created_at, created_month |
| products | sku | name, category, supplier_id, unit_cost_aed, list_price_aed, on_hand, reorder_level, unit_of_measure, active, incoming_qty, incoming_eta |
| sales_orders | id | customer_id, customer_name, order_date, order_month, promised_date, delivered_date, status, deal_id, salesperson_id, amount_untaxed_aed, amount_tax_aed, amount_total_aed, line_count |
| sales_order_lines | (order_id, line_no) | sku, product_name, quantity, unit_price_aed, unit_cost_aed, line_total_aed |
| purchase_orders | id | supplier_id, supplier_name, order_date, expected_date, status, amount_total_aed, note |
| purchase_order_lines | (order_id, line_no) | sku, quantity, unit_cost_aed, line_total_aed |
| suppliers | id | name, country, currency, payment_terms_days, lead_time_days |
| erp_customers | id | name, city, country |
| invoices | id (InvoiceID) | invoice_number, type, contact_id, contact_name, reference (SO id), date, month, due_date, currency, sub_total, total_tax, total, amount_paid, amount_due, status, fully_paid_on |
| payments | id | invoice_id, invoice_number, contact_id, date, month, amount, reference, payment_type |
| bills | id | type, contact_name, supplier_id, reference (PO id), date, month, due_date, currency, total, amount_due, status, fully_paid_on |
| pnl_months | month | month_to_date, revenue, cost_of_sales, gross_profit, salaries, rent, marketing, other_operating_expenses, net_profit |
| employees | id | first_name, last_name, department, job_title, start_date, monthly_salary_aed, allowances_aed, status, crm_owner_id |
| campaigns | id | name, channel, objective, status, start_date, end_date, daily_budget_aed |
| campaign_insights | (campaign_id, date) | month, spend_aed, impressions, clicks, leads (daily) |
| sales_targets | (owner_id, month) | owner_name, team, target_aed (a NUMBER, parsed from the sheet's text) |
| teams_channels | id | display_name, description |
| teams_messages | id | channel_id, created_at, from_id, from_name, content_type, content, importance |
| sync_runs | id (autoinc) | started_at, finished_at, status (running/success/failed), trigger, counts (JSON), data_as_of, api_requests, error |
| users | id (text uuid) | email (unique, store lower-cased), name, role ('ceo'/'sales'), owner_id, password_hash, active, created_at, last_login_at |
| audit_events | id (autoinc) | at, user_id, type, detail (JSON), ip |
| schema_meta | key | value (snapshot version, applied app migrations) |

Row types: `UserRow`, `NewUserRow`, `AuditEventRow`, `SyncRunRow` are exported from `@/lib/db/schema`. Auth uses
`getDb()` from `@/lib/db` with the `users` and `audit_events` tables. The sync itself writes an `audit_events` row of type `sync`
(user_id null) for every run.

### Sync semantics

1. Insert a `sync_runs` row with status `running`. If another run started under 15 minutes ago and is still running, skip.
2. Read `/health` (gives `data_as_of`), then fetch **everything** into memory: four lanes in parallel sharing one rate limiter.
3. Transform, de-duplicate by key, refuse to continue if deals/companies/invoices/sales orders/products came back empty.
4. Write **one atomic libSQL batch**: for each of the 21 snapshot tables `DELETE` then chunked `INSERT`s, then mark the run
   `success` with counts and `data_as_of`, plus the audit row. Any failure rolls the whole batch back and readers keep the previous
   complete snapshot; the run is marked `failed` with the error.

### API client notes (`src/lib/tamra/client.ts`)

| System | Paging the client implements |
|---|---|
| CRM | `limit=100`, `after` from `paging.next.after` until no `paging.next` |
| ERP | `page` from 1, `page_size=200`, until `next` is null |
| Finance | `page` from 1 (100 per page fixed) until `pagination.pageCount` |
| Marketing | `limit=500`, `after` from `paging.cursors.after` until no `paging.next` |
| Teams | `$top=50`, follow `@odata.nextLink` (absolute URL, host checked) until missing |

Rate limit: `X-RateLimit-Remaining` and `X-RateLimit-Reset` are read on every response, and requests pause when 4 or fewer
remain in the window. On `429` the client waits `Retry-After` seconds. Network errors and 5xx retry with exponential backoff
(5 attempts). At most 4 requests are in flight. Other 4xx responses throw `TamraApiError(status, path, code)`.

## Data facts that shape the metrics

- **Deals from before June 2025 are kept.** The API says the data runs from June 2025, but 142 deals closed in April and May 2025
  (51 of them closedwon), deals were created from 2025-04-03, and 37 invoices and the first marketing insights date from April 2025.
  The P&L starts at 2025-06. All-time CRM and marketing figures include these early records. Pass `from: "2025-06-01"` to match the
  P&L window.
- The 209 open deals have no `closedate`, so they never appear in period-filtered won/lost numbers.
- P&L `Revenue` for a month equals the sum of invoice `SubTotal` (excl. VAT) dated in that month. Invoice `Total`, AR and collections include 5% VAT.
- Two purchase-order lines have `quantity: 0` but a non-zero `line_total_aed`: PO-00161 and PO-00171, both TT-1001. The PO's
  `amount_total_aed` excludes them. Incoming-stock figures ignore lines with quantity 0. So TT-1001's only real incoming stock is
  PO-00181 (400 units, ETA 2026-12-18), which matches the Leadership channel message.
- 5 bills are `AUTHORISED` with `Total = 0`. Payables count only bills with `AmountDue > 0`.
- Deal `amount` is not the same as the sales-order value (1042 of 1045 linked deals differ). Revenue figures come from finance,
  pipeline and won figures from the CRM.
- Employees carry `CrmOwnerId` for the six account managers (stored as `employees.crm_owner_id`).

## Query layer (`@/lib/data`)

Rules every function follows: `user: SessionUser` comes first, `assertAccess(user, domain)` runs before any query, and a wrong
role gets `AccessDeniedError`, which the caller should turn into a 403 or a redirect. Dates are inclusive `YYYY-MM-DD`, months are
`YYYY-MM`, and malformed values throw. Money is AED rounded to 2 dp. Ratios are fractions rounded to 4 dp (0.3373 = 33.73%), and
`null` when the denominator is 0. "Today" is always `getDataAsOf()`, never the wall clock.

**Owner policy:** `RESTRICT_ACCOUNT_MANAGERS_TO_OWN_RECORDS` in `_shared.ts` is currently **false**, so every sales user sees the
whole CRM and `ownerId` is just a filter. Set it to true and a sales user with an `ownerId` is pinned to their own deals, contacts,
companies and targets in every CRM and targets function, whatever filter they pass.

Shared types: `Page<T> = { rows, total, page, pageSize, pageCount }` (pageSize default 25, max 200).
`DateRange = { from?, to? }`.

### Meta (any signed-in user)

| Function | Returns | Definition |
|---|---|---|
| `getDataAsOf()` | `Promise<IsoDate>` | `data_as_of` of the latest successful sync, else `DATA_AS_OF_FALLBACK` (2026-11-26). Cached 60 s. Takes no user. |
| `getLastSync(user, { includeFailed? })` | `Promise<SyncInfo \| null>` | Latest successful run, or the latest attempt with `includeFailed`. `error` is only filled for the CEO. |
| `listSyncRuns(user, limit=20)` | `Promise<SyncInfo[]>` | CEO only. Returns `[]` for other roles. |

`SyncInfo = { id, status, trigger, startedAt, finishedAt, dataAsOf, counts, apiRequests, error }`

### CRM (domain `crm`: CEO and sales)

`CrmFilter = { ownerId?, from?, to? }`. **from/to apply to `close_date`** and so only affect won/lost figures. Open figures are
always the current pipeline snapshot.

| Function | Returns | Definition |
|---|---|---|
| `listOwners(user)` | `OwnerInfo[]` `{id,name,email,team}` | The six account managers |
| `getCrmSummary(user, f?)` | `CrmSummary` `{openDeals, openAmount, wonDeals, wonAmount, lostDeals, lostAmount, winRate, winRateByAmount, avgWonDealAmount, totalDeals}` | winRate = won / (won + lost) by count. winRateByAmount uses amounts. avgWonDealAmount = wonAmount / wonDeals. totalDeals counts all stages, owner filter only. |
| `getPipelineByStage(user, f?)` | `StageRow[]` `{stage,label,order,isOpen,count,amount}` | All 7 stages in pipeline order, zero rows included |
| `getWonLostByMonth(user, f?)` | `WonLostMonth[]` `{month,wonCount,wonAmount,lostCount,lostAmount,winRate}` | Grouped by close month, ascending. Months with no closes are omitted. |
| `getWinRate(user, f?)` | `WinRate` `{won,lost,wonAmount,lostAmount,winRate,winRateByAmount}` | Same numbers as the summary |
| `getDealsByOwner(user, f?)` | `OwnerPerformance[]` `{ownerId,ownerName,team,openCount,openAmount,wonCount,wonAmount,lostCount,lostAmount,winRate,avgWonDealAmount}` | Sorted by wonAmount desc |
| `getDealsByCompany(user, f & {limit?=20})` | `CompanyPerformance[]` `{companyId,companyName,industry,city,country,ownerId,dealCount,openCount,openAmount,wonCount,wonAmount,lostCount,lastWonDate}` | Sorted by deal count desc |
| `getTopCustomers(user, f & {limit?=10})` | `CompanyPerformance[]` | Companies with wonAmount > 0, sorted by closed-won amount desc |
| `getLostReasons(user, f?)` | `LostReasonRow[]` `{reason,count,amount,share}` | closedlost grouped by lost_reason. A null reason shows as "Not recorded". share = count / all lost. |
| `listDeals(user, DealFilters)` | `Page<DealRow>` | Filters: `ownerId, stage (one or array), status ('open'/'won'/'lost'/'closed'), companyId, campaignId, search (deal or company name), minAmount, maxAmount, from/to (close_date), createdFrom/createdTo, page, pageSize, sort ('closeDate'/'amount'/'createdAt'/'dealName'/'stage'), dir`. Default sort is closeDate desc with nulls last. |
| `getDeal(user, id)` | `DealRow \| null` | |
| `listCompanies(user)` | `CompanyOption[]` `{id,name,ownerId}` | For dropdowns |
| `getContactsByLeadSource(user, {ownerId?,from?,to?})` | `LeadSourceRow[]` `{leadSource,contacts,leads,opportunities,customers,customerRate}` | from/to apply to contact `created_at`. customerRate = customers / contacts (lifecycle_stage). |
| `getContactsByCampaign(user, …)` | `ContactsByCampaignRow[]` (adds `campaignId,campaignName,channel`) | Campaign name and channel only, no spend, so this is safe for sales |

`DealRow = { id, dealName, amount, stage, stageLabel, isOpen, closeDate, createdAt, ownerId, ownerName, companyId, companyName, contactId, campaignId, lostReason }`

### Targets (domain `targets`: CEO and sales)

| Function | Returns | Definition |
|---|---|---|
| `getTargetsVsActual(user, {year?=2026, ownerId?})` | `TargetMonthRow[]` `{ownerId,ownerName,team,month,targetAed,actualAed,wonCount,attainment,monthToDate}` | One row per (owner, month) in the sheet (6 × Jan to Nov 2026). **Actual = SUM(amount) of closedwon deals with that owner_id whose close_date falls in the month.** attainment = actual / target. monthToDate marks the data_as_of month. |
| `getTargetsSummary(user, {year?, ownerId?})` | `TargetsSummary` `{year, asOfMonth, owners: TargetOwnerSummary[], team}` | YTD = Jan through the data_as_of month inclusive (November is month to date). Current month = data_as_of month. Owners sorted by YTD attainment desc. `team` sums all owners. |

`TargetOwnerSummary = { ownerId, ownerName, team, targetYtd, actualYtd, attainmentYtd, currentMonth, currentTarget, currentActual, currentAttainment, targetFullYear }`

### ERP (domain `erp`: CEO only)

| Function | Returns | Definition |
|---|---|---|
| `getErpSummary(user)` | `ErpSummary` `{asOf, orders, openOrders, openOrdersAmountAed, waitingStockOrders, openPastPromised, inventoryValueAed, skusAtOrBelowReorder, openPurchaseOrders, openPurchaseOrdersAmountAed}` | open = status ≠ delivered. inventory value = Σ on_hand × unit_cost_aed (active products). Open PO = status ≠ received. |
| `getOrdersByStatus(user, {from?,to?})` | `OrderStatusRow[]` `{status,count,amountTotalAed,amountUntaxedAed}` | from/to apply to order_date |
| `getOrdersByMonth(user, {from?,to?})` | `{month, orders, amountTotalAed}[]` | By order month |
| `getLateDeliveries(user, {from?,to?})` | `LateDeliveries` `{asOf, delivered, deliveredLate, onTimeRate, avgDaysLate, openOverdue, openOverdueAmountAed, byMonth[], worst[]}` | Late = delivered_date > promised_date. avgDaysLate is over late orders only. openOverdue = not delivered and promised_date < asOf. byMonth groups by promised month. `worst` = all open-overdue orders plus the 20 latest deliveries, by daysLate desc. from/to apply to promised_date. |
| `listOpenOrders(user, {status?})` | `OpenOrderRow[]` (adds `salespersonId, dealId, skus[]`) | daysLate = asOf − promised (negative means not yet due) |
| `getOrdersWaitingStock(user)` | `WaitingStockRow[]` `{sku,productName,orders,quantity,lineAmountAed,onHand,incomingQty,nextIncomingDate}` | waiting_stock orders grouped by line SKU. An order with 2 SKUs counts under both. |
| `getStockBelowReorder(user)` | `StockRow[]` | Active products with **on_hand ≤ reorder_level**, biggest shortfall first |
| `listProducts(user)` | `StockRow[]` | All active products |
| `getIncomingStock(user)` | `IncomingStockRow[]` `{poId,supplierId,supplierName,orderDate,expectedDate,status,note,sku,productName,quantity,lineTotalAed,overdue}` | Lines of POs not yet received with quantity > 0, by expected date. overdue = expectedDate < asOf. |
| `getTopProducts(user, {from?,to?,limit?=10,by?='revenue'/'quantity'/'margin'})` | `TopProductRow[]` `{sku,name,category,orders,quantity,revenueAed,costAed,grossMarginAed,marginPct}` | From sales-order lines (all statuses). revenue = Σ line_total (excl. VAT). cost = Σ qty × line unit_cost. |
| `getPurchaseOrderSummary(user, {from?,to?})` | `PurchaseOrderSummary` `{byStatus[], bySupplier[], open[]}` | from/to apply to PO order_date. `open` = every PO not received (any period). |

`StockRow = { sku, name, category, supplierId, supplierName, onHand, reorderLevel, shortfall, unitCostAed, listPriceAed, incomingQty, nextIncomingDate, productIncomingQty, productIncomingEta, leadTimeDays }`
(incomingQty and nextIncomingDate come from open PO lines. The productIncoming* fields are as the ERP reports them.)

### Finance (domain `finance`: CEO only)

Overdue = `Status = AUTHORISED` and `DueDate < data_as_of`. Invoice amounts include VAT.

| Function | Returns | Definition |
|---|---|---|
| `getPnlByMonth(user, {fromMonth?, toMonth?})` | `PnlMonthRow[]` `{month, monthToDate, revenue, costOfSales, grossProfit, salaries, rent, marketing, otherOperatingExpenses, operatingExpenses, totalExpenses, netProfit, grossMarginPct, netMarginPct}` | Straight from the P&L report (2025-06 to 2026-11, with Nov as month to date). operatingExpenses = salaries + rent + marketing + other. totalExpenses = costOfSales + operatingExpenses. |
| `getPnlTotals(user, {fromMonth?, toMonth?})` | `PnlTotals` (same fields summed, plus `fromMonth, toMonth, months, includesMonthToDate`) | |
| `getFinanceSummary(user)` | `FinanceSummary` `{asOf, currentMonth, previousMonth, ytd:{year,revenue,grossProfit,netProfit,totalExpenses}, receivables:{outstanding,overdue,overdueCount,dso}, payables:{outstanding,overdue,dueNext30}}` | One call for the overview tiles |
| `getReceivablesSummary(user)` | `ReceivablesSummary` `{asOf, outstandingCount, outstandingAmount, overdueCount, overdueAmount, notYetDueAmount, aging[]}` | Σ AmountDue of AUTHORISED invoices. **Aging by days past due = asOf − DueDate:** `current` ≤ 0, `0-30` = 1 to 30, `31-60`, `61-90`, `90+` > 90. |
| `listInvoices(user, InvoiceFilters)` | `Page<InvoiceRow>` | `status`: 'outstanding' (default) / 'overdue' / 'paid' / 'all'. Also `contactId, bucket, from/to (invoice Date), sort ('dueDate'/'amountDue'/'date'/'total'), dir`. Each row has `daysOverdue` and `bucket` (null when paid). |
| `getOverdueByCustomer(user, {limit?=20})` | `OverdueCustomerRow[]` `{contactId,contactName,invoices,amountDue,oldestDueDate,maxDaysOverdue}` | Overdue invoices only, by amount desc |
| `getCollectionsByMonth(user, {from?,to?})` | `CollectionsMonth[]` `{month, collected, payments, invoiced, invoicesIssued}` | collected = Σ payment Amount by payment date. invoiced = Σ invoice Total by invoice date. |
| `getDso(user, {days?=90})` | `Dso` `{asOf, days, receivables, creditSales, dso}` | **DSO = outstanding AR ÷ Σ invoice Total dated in (asOf − days, asOf] × days.** Currently 51.0. |
| `getTopCustomersByInvoiced(user, {from?,to?,limit?=10})` | `CustomerRevenueRow[]` `{contactId,contactName,invoices,invoiced,paid,outstanding}` | |
| `getBillsPayable(user)` | `BillsPayable` `{asOf, outstandingCount, outstandingAmount, overdueCount, overdueAmount, dueNext30Amount, bills: BillRow[]}` | Bills with status ≠ PAID and AmountDue > 0. dueNext30 = due in [asOf, asOf + 30]. |

### Payroll (domain `payroll`: CEO only, kept separate from finance)

| Function | Returns | Definition |
|---|---|---|
| `getPayrollSummary(user)` | `PayrollSummary` `{headcount, monthlySalaryAed, monthlyAllowancesAed, monthlyTotalAed, annualTotalAed, byDepartment[]}` | ACTIVE employees from the register. Monthly total = salary + allowances (758,375 today, which equals the P&L Salaries line for full months). annual = monthly × 12. |
| `listEmployees(user)` | `EmployeeRow[]` `{id,name,department,jobTitle,startDate,monthlySalaryAed,allowancesAed,monthlyTotalAed,status,crmOwnerId}` | |

### Marketing (domain `marketing`: CEO only)

Spend, impressions, clicks and leads come from the daily insights, with from/to on the insight date. **Attribution:** a CRM deal's
`campaign_id` is the campaign that brought the lead. Attributed revenue = Σ amount of closedwon deals with that campaign_id, with
from/to on close_date. **ROAS = attributed revenue ÷ spend** (2 dp). **CPL = spend ÷ platform leads.** crmContacts and deals count
CRM records carrying the campaign_id, with from/to on created_at.

| Function | Returns | Definition |
|---|---|---|
| `getMarketingByCampaign(user, {from?,to?,channel?})` | `CampaignPerformance[]` `{campaignId,name,channel,objective,status,startDate,endDate,dailyBudgetAed,spendAed,impressions,clicks,leads,ctr,cpcAed,cplAed,crmContacts,deals,wonDeals,lostDeals,wonRevenueAed,roas,costPerWonDealAed,winRate}` | All 22 campaigns, spend desc |
| `getMarketingByChannel(user, {from?,to?})` | `ChannelPerformance[]` (the same metrics plus `campaigns`) | google / meta / linkedin |
| `getMarketingSummary(user, {from?,to?,channel?})` | Totals with the same metrics | |
| `getMarketingByMonth(user, {from?,to?,channel?})` | `MarketingMonth[]` `{month,spendAed,impressions,clicks,leads,cplAed}` | |

Today: total spend 669,363.55 AED, 15,787 leads (equal to CRM contacts). LinkedIn has a CPL of 386 AED and ROAS of 3.66,
against Google's 21.9 CPL and 160.4 ROAS. The LinkedIn Facility Managers Q3 2026 campaign spent 92,745 AED with 0 won deals.

### Teams (domain `teams`: CEO only)

| Function | Returns | Definition |
|---|---|---|
| `getLatestMessages(user, {perChannel?=5 (max 50), channelId?, importance?: 'high'})` | `ChannelWithMessages[]` `{channelId,name,description,messageCount,latestAt,messages: TeamsMessageRow[]}` | Newest first within each channel |
| `getImportantMessages(user, {limit?=10})` | `(TeamsMessageRow & {channelName})[]` | importance = high across all channels, newest first (for Alerts) |

`TeamsMessageRow = { id, channelId, createdAt, fromId, fromName, content, importance }`

## Verification (last run 2026-11-28, data_as_of 2026-11-26): 23/23 passed

Each figure below was computed by the query layer from the DB, then compared with the API:
schema columns; deals total 3307; closedwon OWN-102 = 143 deals / 7,092,200 AED; stage counts closedwon 1045, closedlost 2053,
contractsent 52; contacts 15,787, linkedin 658; invoices 2286; unpaid 178; AR 5,326,438.16; overdue 101; sales orders 2374;
waiting_stock 60; P&L revenue 55,851,149.06 and net profit 5,861,393.89 (all months); payments 2108; marketing spend 669,363.55
and leads 15,787 (daily sum against the API's campaign-level totals); OWN-101 January target 985,000; closedwon since 2026-11-01 = 50;
active headcount 34.
