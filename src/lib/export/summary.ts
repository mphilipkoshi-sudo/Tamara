import "server-only";

import { assertAccess, type SessionUser } from "@/lib/contracts";
import {
  getCrmSummary,
  getDataAsOf,
  getErpSummary,
  getFinanceSummary,
  getMarketingSummary,
  getOverdueByCustomer,
  getTargetsSummary,
} from "@/lib/data";
import { getAlertReport, CATEGORY_META, type Alert } from "@/lib/alerts";
import {
  formatAED,
  formatAEDCompact,
  formatDate,
  formatDateTime,
  formatMonth,
  formatNumber,
  formatPercent,
} from "@/components/ui/format";
import { addDays } from "@/lib/alerts/rules";

/** Escape text for HTML element content and attribute values. */
export function escapeHtml(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const e = escapeHtml;

function kpi(label: string, value: string, note?: string) {
  return `<div class="kpi"><div class="kpi-label">${e(label)}</div><div class="kpi-value">${e(value)}</div>${
    note ? `<div class="kpi-note">${e(note)}</div>` : ""
  }</div>`;
}

const SEV_LABEL: Record<Alert["severity"], string> = { critical: "Critical", warning: "Warning", info: "Info" };

/**
 * One-page printable executive summary (CEO only). Returns a full HTML document that opens the browser's
 * print dialog ("Save as PDF") unless `autoPrint` is false. Every figure comes from the query layer.
 */
export async function buildExecutiveSummaryHtml(user: SessionUser, opts: { autoPrint?: boolean } = {}): Promise<string> {
  // The summary spans every domain, so it is CEO-only; each query below checks its own domain again.
  for (const d of ["crm", "targets", "erp", "finance", "marketing"] as const) assertAccess(user, d);
  const asOf = await getDataAsOf();
  const year = asOf.slice(0, 4);
  const mWindow = { from: addDays(asOf, -29), to: asOf };
  const [fin, crmYtd, crmOpen, erp, targets, mkt, overdue, report] = await Promise.all([
    getFinanceSummary(user),
    getCrmSummary(user, { from: `${year}-01-01`, to: asOf }),
    getCrmSummary(user),
    getErpSummary(user),
    getTargetsSummary(user, { year: Number(year) }),
    getMarketingSummary(user, mWindow),
    getOverdueByCustomer(user, { limit: 5 }),
    getAlertReport(user),
  ]);

  const cur = fin.currentMonth;
  const topAlerts = report.alerts.filter((a) => a.severity === "critical" && a.id !== "receivables:total").slice(0, 6);
  const t = targets.team;

  const ownerRows = targets.owners
    .map(
      (o) => `<tr><td>${e(o.ownerName)}</td><td class="n">${e(formatAED(o.targetYtd))}</td><td class="n">${e(
        formatAED(o.actualYtd),
      )}</td><td class="n">${e(formatPercent(o.attainmentYtd))}</td><td class="n">${e(formatPercent(o.currentAttainment))}</td></tr>`,
    )
    .join("");

  const overdueRows = overdue
    .map(
      (o) => `<tr><td>${e(o.contactName ?? o.contactId ?? "Unknown")}</td><td class="n">${o.invoices}</td><td class="n">${e(
        formatAED(o.amountDue),
      )}</td><td class="n">${o.maxDaysOverdue} days</td></tr>`,
    )
    .join("");

  const alertItems = topAlerts.length
    ? topAlerts
        .map(
          (a) =>
            `<li><span class="sev sev-${a.severity}">${SEV_LABEL[a.severity]}</span><span class="cat">${e(
              CATEGORY_META[a.category].label,
            )}</span> <strong>${e(a.title)}</strong><br><span class="muted">${e(a.detail)}</span></li>`,
        )
        .join("")
    : `<li class="muted">No critical alerts.</li>`;

  const counts = report.counts.bySeverity;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Executive summary · ${e(formatDate(asOf))} · Tamra</title>
<style>
  @page { size: A4; margin: 12mm; }
  :root { --ink:#1c1915; --ink2:#5f574b; --ink3:#7d7466; --line:rgba(28,25,21,.12); --brand:#1f5e45; --gold:#b08a2e;
          --canvas:#f6f2ea; --surface:#fffdf8; --danger:#b3261e; --warning:#8a5a00; --info:#2d5fb0; }
  * { box-sizing: border-box; }
  html, body { margin:0; background:var(--canvas); color:var(--ink);
    font: 12px/1.45 "Geist", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    -webkit-print-color-adjust: exact; print-color-adjust: exact; font-variant-numeric: tabular-nums; }
  .page { max-width: 210mm; margin: 24px auto; background: var(--surface); padding: 14mm 14mm 10mm; border:1px solid var(--line);
    border-radius: 14px; box-shadow: 0 10px 30px rgba(28,25,21,.08); }
  header { display:flex; justify-content:space-between; align-items:flex-end; gap:16px; padding-bottom:10px;
    border-bottom: 2px solid var(--brand); }
  .brand { font: 600 11px/1 ui-sans-serif, system-ui; letter-spacing:.14em; text-transform:uppercase; color:var(--brand); }
  h1 { font: 600 24px/1.15 "Fraunces", Georgia, "Times New Roman", serif; margin:6px 0 0; letter-spacing:-.01em; }
  h2 { font: 600 12px/1 ui-sans-serif, system-ui; letter-spacing:.08em; text-transform:uppercase; color:var(--ink2);
    margin: 16px 0 8px; }
  .meta { text-align:right; color:var(--ink3); font-size:11px; }
  .meta strong { color: var(--ink); }
  .grid { display:grid; grid-template-columns: repeat(4, 1fr); gap:8px; }
  .kpi { border:1px solid var(--line); border-radius:10px; padding:8px 10px; break-inside: avoid; }
  .kpi-label { color:var(--ink3); font-size:10.5px; }
  .kpi-value { font-size:16px; font-weight:600; margin-top:2px; letter-spacing:-.01em; }
  .kpi-note { color:var(--ink3); font-size:10px; margin-top:1px; }
  .cols { display:grid; grid-template-columns: 1.15fr 1fr; gap:16px; }
  table { width:100%; border-collapse:collapse; font-size:11px; }
  th { text-align:left; color:var(--ink3); font-weight:500; border-bottom:1px solid var(--line); padding:4px 6px; }
  td { border-bottom:1px solid var(--line); padding:4px 6px; }
  th.n, td.n { text-align:right; white-space:nowrap; }
  tfoot td { font-weight:600; border-bottom:0; }
  ul.alerts { list-style:none; margin:0; padding:0; }
  ul.alerts li { padding:5px 0; border-bottom:1px solid var(--line); break-inside: avoid; }
  .sev { display:inline-block; font-size:9.5px; font-weight:600; border-radius:999px; padding:1px 6px; margin-right:6px;
    border:1px solid currentColor; }
  .sev-critical { color:var(--danger); } .sev-warning { color:var(--warning); } .sev-info { color:var(--info); }
  .cat { color:var(--ink3); font-size:10.5px; }
  .muted { color:var(--ink2); }
  footer { margin-top:14px; padding-top:8px; border-top:1px solid var(--line); color:var(--ink3); font-size:10px;
    display:flex; justify-content:space-between; gap:12px; }
  .toolbar { max-width:210mm; margin: 16px auto 0; display:flex; justify-content:flex-end; gap:8px; }
  .toolbar button, .toolbar a { font: 500 13px/1 ui-sans-serif, system-ui; border-radius:10px; padding:9px 14px; cursor:pointer;
    border:1px solid var(--line); background:var(--surface); color:var(--ink); text-decoration:none; }
  .toolbar button { background:var(--brand); color:#fff; border-color:var(--brand); }
  @media print {
    html, body { background:#fff; }
    .page { margin:0; border:0; border-radius:0; box-shadow:none; padding:0; max-width:none; }
    .toolbar { display:none; }
  }
  @media (max-width: 720px) { .grid { grid-template-columns: repeat(2, 1fr); } .cols { grid-template-columns: 1fr; }
    .page { margin: 12px; padding: 18px; } header { flex-direction:column; align-items:flex-start; } .meta { text-align:left; } }
</style>
</head>
<body>
<div class="toolbar"><a href="/ceo">Back to dashboard</a><button type="button" onclick="window.print()">Print / Save as PDF</button></div>
<main class="page">
  <header>
    <div>
      <div class="brand">Tamra Trading LLC</div>
      <h1>Executive summary</h1>
    </div>
    <div class="meta">Data as of <strong>${e(formatDate(asOf))}</strong><br>Generated ${e(formatDateTime(new Date().toISOString()))}<br>Prepared for ${e(user.name)} · Confidential</div>
  </header>

  <h2>Finance · ${e(year)} year to date</h2>
  <div class="grid">
    ${kpi("Revenue YTD", formatAEDCompact(fin.ytd.revenue), "P&L, excl. VAT")}
    ${kpi("Net profit YTD", formatAEDCompact(fin.ytd.netProfit), cur ? `${formatMonth(cur.month)}${cur.monthToDate ? " MTD" : ""}: ${formatAEDCompact(cur.netProfit)}` : undefined)}
    ${kpi("Receivables", formatAEDCompact(fin.receivables.outstanding), `${formatAEDCompact(fin.receivables.overdue)} overdue (${formatNumber(fin.receivables.overdueCount)} invoices)`)}
    ${kpi("DSO", fin.receivables.dso == null ? "–" : `${formatNumber(fin.receivables.dso, 1)} days`, `Payables due in 30 days: ${formatAEDCompact(fin.payables.dueNext30)}`)}
  </div>

  <h2>Sales and operations</h2>
  <div class="grid">
    ${kpi("Open pipeline", formatAEDCompact(crmOpen.openAmount), `${formatNumber(crmOpen.openDeals)} open deals`)}
    ${kpi("Won YTD (CRM)", formatAEDCompact(crmYtd.wonAmount), `${formatNumber(crmYtd.wonDeals)} deals · win rate ${formatPercent(crmYtd.winRate)}`)}
    ${kpi("Target attainment YTD", formatPercent(t.attainmentYtd), `${formatAEDCompact(t.actualYtd)} of ${formatAEDCompact(t.targetYtd)}`)}
    ${kpi("Open sales orders", formatNumber(erp.openOrders), `${formatNumber(erp.waitingStockOrders)} waiting stock · ${formatNumber(erp.openPastPromised)} past promised`)}
    ${kpi("Inventory value", formatAEDCompact(erp.inventoryValueAed), `${formatNumber(erp.skusAtOrBelowReorder)} SKUs at or below reorder`)}
    ${kpi("Open purchase orders", formatAEDCompact(erp.openPurchaseOrdersAmountAed), `${formatNumber(erp.openPurchaseOrders)} POs`)}
    ${kpi("Marketing spend (30 days)", formatAEDCompact(mkt.spendAed), `${formatNumber(mkt.leads)} leads · CPL ${mkt.cplAed == null ? "–" : formatAED(mkt.cplAed)}`)}
    ${kpi("Open alerts", formatNumber(report.counts.total), `${counts.critical} critical · ${counts.warning} warning · ${counts.info} info`)}
  </div>

  <div class="cols">
    <section>
      <h2>Critical alerts</h2>
      <ul class="alerts">${alertItems}</ul>
    </section>
    <section>
      <h2>Sales vs targets · ${e(year)}</h2>
      <table>
        <thead><tr><th>Account manager</th><th class="n">Target YTD</th><th class="n">Won YTD</th><th class="n">YTD</th><th class="n">${e(formatMonth(targets.asOfMonth))}</th></tr></thead>
        <tbody>${ownerRows}</tbody>
        <tfoot><tr><td>Team</td><td class="n">${e(formatAED(t.targetYtd))}</td><td class="n">${e(formatAED(t.actualYtd))}</td><td class="n">${e(formatPercent(t.attainmentYtd))}</td><td class="n">${e(formatPercent(t.currentAttainment))}</td></tr></tfoot>
      </table>
      <h2>Largest overdue customers</h2>
      <table>
        <thead><tr><th>Customer</th><th class="n">Invoices</th><th class="n">Overdue</th><th class="n">Oldest</th></tr></thead>
        <tbody>${overdueRows || `<tr><td colspan="4" class="muted">Nothing overdue.</td></tr>`}</tbody>
      </table>
    </section>
  </div>

  <footer><span>Figures computed from the synced Tamra records (CRM, ERP, Finance, Marketing, Sheets). Money in AED. "Today" is the data's as-of date.</span><span style="white-space:nowrap">tamra · executive</span></footer>
</main>
${opts.autoPrint === false ? "" : `<script>window.addEventListener("load",function(){setTimeout(function(){window.print()},350)});</script>`}
</body>
</html>`;
}
