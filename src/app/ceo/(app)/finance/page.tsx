import { Banknote, Clock, Eye, EyeOff, HandCoins, Landmark, Percent, Receipt, Scale, Wallet } from "lucide-react";
import { requireUser } from "@/lib/auth";
import {
  getBillsPayable,
  getCollectionsByMonth,
  getDataAsOf,
  getDso,
  getOverdueByCustomer,
  getPayrollSummary,
  getPnlByMonth,
  getPnlTotals,
  getReceivablesSummary,
  listEmployees,
  listInvoices,
  type AgingBucket,
} from "@/lib/data";
import { BarChart, ChartCard, DonutChart, LineChart } from "@/components/charts";
import {
  ButtonLink,
  Callout,
  Card,
  CardHeader,
  ChartGrid,
  DateRangePicker,
  FilterBar,
  KpiGrid,
  PageHeader,
  SectionHeader,
  Stack,
  StatTile,
  StatusBadge,
  Table,
  formatAED,
  formatAEDCompact,
  formatMonth,
  formatNumber,
  formatPercent,
  dateRangeFromSearchParams,
  type Status,
} from "@/components/ui";
import { param, withParams, type SearchParams } from "@/components/ceo/params";
import { ExportButton } from "@/components/extras/ExportButton";

export const metadata = { title: "Finance" };

const BUCKET_LABEL: Record<AgingBucket, string> = {
  current: "Not yet due",
  "0-30": "1–30 days",
  "31-60": "31–60 days",
  "61-90": "61–90 days",
  "90+": "Over 90 days",
};
const BUCKET_STATUS: Record<AgingBucket, Status> = { current: "good", "0-30": "warning", "31-60": "warning", "61-90": "serious", "90+": "critical" };

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Merge departments with fewer than 2 people so an aggregate never reveals one person's pay. */
function protectSmallGroups<T extends { department: string; headcount: number; monthlySalaryAed: number; monthlyAllowancesAed: number; monthlyTotalAed: number }>(
  rows: T[],
) {
  const big = rows.filter((r) => r.headcount >= 2);
  const small = rows.filter((r) => r.headcount < 2);
  if (small.length === 0) return big;
  const merged = {
    department: small.map((r) => r.department).join(" & "),
    headcount: small.reduce((s, r) => s + r.headcount, 0),
    monthlySalaryAed: r2(small.reduce((s, r) => s + r.monthlySalaryAed, 0)),
    monthlyAllowancesAed: r2(small.reduce((s, r) => s + r.monthlyAllowancesAed, 0)),
    monthlyTotalAed: r2(small.reduce((s, r) => s + r.monthlyTotalAed, 0)),
  };
  return [...big, merged];
}

export default async function CeoFinancePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requireUser(["ceo"]);
  const sp = await searchParams;
  const asOf = await getDataAsOf();
  const range = dateRangeFromSearchParams(sp, asOf, "ytd");
  const fromMonth = range.from?.slice(0, 7);
  const toMonth = range.to.slice(0, 7);
  const showSalaries = param(sp, "salaries") === "show";

  const [pnl, totals, ar, dso, overdue, byCustomer, collections, ap, payroll, employees] = await Promise.all([
    getPnlByMonth(user, { fromMonth, toMonth }),
    getPnlTotals(user, { fromMonth, toMonth }),
    getReceivablesSummary(user),
    getDso(user),
    listInvoices(user, { status: "overdue", sort: "dueDate", dir: "asc", pageSize: 200 }),
    getOverdueByCustomer(user, { limit: 10 }),
    getCollectionsByMonth(user, { from: range.from ?? undefined, to: range.to }),
    getBillsPayable(user),
    getPayrollSummary(user),
    // Individual salaries are only read when the CEO explicitly asks to see them.
    showSalaries ? listEmployees(user) : Promise.resolve(null),
  ]);

  const monthsLabel =
    totals.fromMonth && totals.toMonth
      ? totals.fromMonth === totals.toMonth
        ? formatMonth(totals.fromMonth)
        : `${formatMonth(totals.fromMonth)} – ${formatMonth(totals.toMonth)}`
      : "No P&L months in range";
  const mtdNote = totals.includesMonthToDate ? ` · ${formatMonth(toMonth)} is month to date` : "";
  const collected = r2(collections.reduce((s, m) => s + m.collected, 0));
  const invoiced = r2(collections.reduce((s, m) => s + m.invoiced, 0));
  const overdueTotal = r2(overdue.rows.reduce((s, r) => s + r.amountDue, 0));
  const departments = protectSmallGroups(payroll.byDepartment);
  const activeEmployees = employees?.filter((e) => e.status === "ACTIVE") ?? [];

  return (
    <Stack>
      <PageHeader
        eyebrow="Finance"
        title="Cash and profitability"
        description={`Profit and loss for ${monthsLabel}${mtdNote}. Receivables, payables and payroll are as of the data date.`}
        actions={
          <FilterBar>
            <DateRangePicker asOf={asOf} defaultPreset="ytd" presets={["mtd", "qtd", "ytd", "12m", "lastMonth", "lastYear", "all"]} allowCustom={false} />
            <ExportButton dataset="invoices" label="Export invoices" params={{ from: range.from, to: range.to }} />
            <ExportButton dataset="overdue" label="Export overdue" />
          </FilterBar>
        }
      />

      <KpiGrid>
        <StatTile label="Revenue" value={totals.revenue} format="aed" icon={<Landmark />} hint={`${formatNumber(totals.months)} months · excl. VAT`} />
        <StatTile label="Gross profit" value={totals.grossProfit} format="aed" icon={<Percent />} hint={`margin ${formatPercent(totals.grossMarginPct)}`} />
        <StatTile label="Net profit" value={totals.netProfit} format="aed" icon={<Scale />} hint={`margin ${formatPercent(totals.netMarginPct)}`} />
        <StatTile label="Operating expenses" value={totals.operatingExpenses} format="aed" icon={<Wallet />} hint="salaries, rent, marketing, other" />
      </KpiGrid>

      <ChartGrid layout="2-1">
        <ChartCard title="Revenue and costs by month" subtitle={`AED${mtdNote}`}>
          <BarChart
            ariaLabel="Revenue and total expenses by month"
            data={pnl.map((m) => ({ month: m.month, revenue: m.revenue, totalExpenses: m.totalExpenses }))}
            categoryKey="month"
            categoryFormat="monthShort"
            valueFormat="aed"
            series={[
              { key: "revenue", label: "Revenue", slot: 1 },
              { key: "totalExpenses", label: "Total expenses", slot: 2 },
            ]}
          />
        </ChartCard>
        <ChartCard title="Where the money goes" subtitle={monthsLabel}>
          <DonutChart
            ariaLabel="Expense mix for the period"
            data={[
              { name: "Cost of sales", value: totals.costOfSales, slot: 2 },
              { name: "Salaries", value: totals.salaries, slot: 3 },
              { name: "Rent", value: totals.rent, slot: 5 },
              { name: "Marketing", value: totals.marketing, slot: 4 },
              { name: "Other operating", value: totals.otherOperatingExpenses, slot: 7 },
            ]}
            valueFormat="aed"
            centerLabel="Expenses"
            centerValue={formatAEDCompact(totals.totalExpenses)}
            legendPosition="bottom"
            size={180}
          />
        </ChartCard>
      </ChartGrid>

      <Card>
        <CardHeader title="Profit and loss by month" subtitle="From the P&L report, AED. Margins are of revenue." />
        <div className="mt-4 border-t border-line">
          <Table
            caption="Profit and loss by month"
            columns={[
              { key: "month", header: "Month", format: "month", strong: true },
              { key: "revenue", header: "Revenue", format: "aed" },
              { key: "costOfSales", header: "Cost of sales", format: "aed", hideBelow: "md" },
              { key: "grossProfit", header: "Gross profit", format: "aed" },
              { key: "grossMarginPct", header: "GM %", format: "percent", hideBelow: "sm" },
              { key: "operatingExpenses", header: "Operating exp.", format: "aed", hideBelow: "lg" },
              { key: "netProfit", header: "Net profit", format: "aed" },
              { key: "netMarginPct", header: "NM %", format: "percent", hideBelow: "sm" },
            ]}
            rows={pnl.map((m) => ({ id: m.month, ...m, display: m.monthToDate ? { month: `${formatMonth(m.month)} (MTD)` } : undefined }))}
            initialSort={{ key: "month", dir: "desc" }}
            totals={{
              revenue: totals.revenue,
              costOfSales: totals.costOfSales,
              grossProfit: totals.grossProfit,
              grossMarginPct: totals.grossMarginPct,
              operatingExpenses: totals.operatingExpenses,
              netProfit: totals.netProfit,
              netMarginPct: totals.netMarginPct,
            }}
            empty={{ title: "No P&L months in this range" }}
          />
        </div>
      </Card>

      <section id="aging" className="scroll-mt-24">
        <SectionHeader title="Receivables" description="Unpaid customer invoices (incl. VAT). Overdue = past due date." />
        <Stack gap="md">
          <KpiGrid>
            <StatTile label="Outstanding" value={ar.outstandingAmount} format="aed" icon={<Receipt />} hint={`${formatNumber(ar.outstandingCount)} invoices`} />
            <StatTile label="Overdue" value={ar.overdueAmount} format="aed" icon={<Clock />} hint={`${formatNumber(ar.overdueCount)} invoices`} />
            <StatTile label="Not yet due" value={ar.notYetDueAmount} format="aed" icon={<Banknote />} />
            <StatTile label="Days sales outstanding" value={dso.dso === null ? null : `${dso.dso} days`} icon={<HandCoins />} hint={`trailing ${dso.days} days`} />
          </KpiGrid>
          <ChartGrid layout="1-2">
            <ChartCard
              title="Aging"
              subtitle="Amount due by days past due"
              table={{
                columns: [
                  { key: "label", header: "Bucket", strong: true, sortable: false },
                  { key: "count", header: "Invoices", format: "number" },
                  { key: "amount", header: "Amount due", format: "aed" },
                ],
                rows: ar.aging.map((a) => ({ id: a.bucket, label: BUCKET_LABEL[a.bucket], count: a.count, amount: a.amount })),
                totals: { count: ar.outstandingCount, amount: ar.outstandingAmount },
              }}
            >
              <BarChart
                ariaLabel="Receivables by aging bucket"
                data={ar.aging.map((a) => ({ bucket: BUCKET_LABEL[a.bucket], amount: a.amount }))}
                categoryKey="bucket"
                orientation="bars"
                valueFormat="aedCompact"
                categoryWidth={110}
                series={[{ key: "amount", label: "Amount due", slot: 2 }]}
              />
            </ChartCard>
            <Card>
              <CardHeader title="Customers with the most overdue" subtitle="Top 10 by overdue amount" />
              <div className="mt-4 border-t border-line">
                <Table
                  caption="Customers with overdue invoices"
                  dense
                  columns={[
                    { key: "contactName", header: "Customer", strong: true },
                    { key: "invoices", header: "Invoices", format: "number", hideBelow: "sm" },
                    { key: "oldestDueDate", header: "Oldest due", format: "date", hideBelow: "md" },
                    { key: "maxDaysOverdue", header: "Max days", format: "number", hideBelow: "sm" },
                    { key: "amountDue", header: "Overdue", format: "aed" },
                  ]}
                  rows={byCustomer.map((c, i) => ({ id: c.contactId ?? `c${i}`, ...c }))}
                  empty={{ title: "Nothing overdue" }}
                />
              </div>
            </Card>
          </ChartGrid>
        </Stack>
      </section>

      <Card id="overdue" className="scroll-mt-24">
        <CardHeader
          title="Overdue invoices"
          subtitle={`${formatNumber(overdue.total)} invoices · ${formatAED(overdueTotal)} due · oldest first`}
        />
        {overdue.total > overdue.rows.length ? (
          <div className="px-5 pt-3 sm:px-6">
            <Callout tone="info">Showing the oldest {formatNumber(overdue.rows.length)} of {formatNumber(overdue.total)}.</Callout>
          </div>
        ) : null}
        <div className="mt-4 border-t border-line">
          <Table
            caption="Overdue invoices"
            maxHeight={520}
            columns={[
              { key: "invoiceNumber", header: "Invoice", strong: true },
              { key: "contactName", header: "Customer", hideBelow: "md" },
              { key: "dueDate", header: "Due", format: "date", hideBelow: "sm" },
              { key: "daysOverdue", header: "Days over", format: "number" },
              { key: "bucket", header: "Aging", hideBelow: "lg" },
              { key: "total", header: "Total", format: "aedExact", hideBelow: "lg" },
              { key: "amountDue", header: "Due", format: "aedExact" },
            ]}
            rows={overdue.rows.map((r) => ({
              id: r.id,
              invoiceNumber: r.invoiceNumber ?? r.id,
              contactName: r.contactName,
              dueDate: r.dueDate,
              daysOverdue: r.daysOverdue,
              bucket: r.bucket,
              total: r.total,
              amountDue: r.amountDue,
              display: r.bucket ? { bucket: <StatusBadge status={BUCKET_STATUS[r.bucket]}>{BUCKET_LABEL[r.bucket]}</StatusBadge> } : undefined,
            }))}
            totals={{ amountDue: overdueTotal }}
            empty={{ title: "Nothing overdue", description: "All invoices are within terms." }}
          />
        </div>
      </Card>

      <section id="collections" className="scroll-mt-24">
      <ChartCard
        title="Collections"
        subtitle={`Cash collected ${formatAED(collected)} vs invoiced ${formatAED(invoiced)} (incl. VAT)`}
        table={{
          columns: [
            { key: "month", header: "Month", format: "month" },
            { key: "invoiced", header: "Invoiced", format: "aed" },
            { key: "collected", header: "Collected", format: "aed" },
            { key: "payments", header: "Payments", format: "number" },
          ],
          rows: collections.map((m) => ({ id: m.month, ...m })),
          totals: { invoiced, collected, payments: collections.reduce((s, m) => s + m.payments, 0) },
        }}
      >
        <LineChart
          ariaLabel="Cash collected and amount invoiced by month"
          data={collections.map((m) => ({ month: m.month, collected: m.collected, invoiced: m.invoiced }))}
          xKey="month"
          valueFormat="aed"
          series={[
            { key: "collected", label: "Collected", slot: 1 },
            { key: "invoiced", label: "Invoiced", slot: 3 },
          ]}
        />
      </ChartCard>
      </section>

      <Card>
        <CardHeader
          title="Bills payable"
          subtitle={`${formatNumber(ap.outstandingCount)} unpaid supplier bills · ${formatAED(ap.outstandingAmount)} outstanding · ${formatAED(ap.overdueAmount)} overdue · ${formatAED(ap.dueNext30Amount)} due in the next 30 days`}
        />
        <div className="mt-4 border-t border-line">
          <Table
            caption="Unpaid supplier bills"
            maxHeight={440}
            columns={[
              { key: "contactName", header: "Supplier", strong: true },
              { key: "reference", header: "PO", hideBelow: "md" },
              { key: "dueDate", header: "Due", format: "date" },
              { key: "state", header: "Status", hideBelow: "sm" },
              { key: "amountDue", header: "Amount due", format: "aedExact" },
            ]}
            rows={ap.bills.map((b) => ({
              id: b.id,
              contactName: b.contactName,
              reference: b.reference,
              dueDate: b.dueDate,
              state: b.daysOverdue,
              amountDue: b.amountDue,
              display: {
                state:
                  b.daysOverdue > 0 ? (
                    <StatusBadge status="serious">{`${b.daysOverdue} days overdue`}</StatusBadge>
                  ) : (
                    <StatusBadge status="info">{b.daysOverdue === 0 ? "Due today" : `Due in ${-b.daysOverdue} days`}</StatusBadge>
                  ),
              },
            }))}
            totals={{ amountDue: ap.outstandingAmount }}
            empty={{ title: "No unpaid bills" }}
          />
        </div>
      </Card>

      <section id="payroll" className="scroll-mt-24">
        <SectionHeader
          title="Payroll"
          description={`${formatNumber(payroll.headcount)} active employees · ${formatAED(payroll.monthlyTotalAed)} a month incl. allowances · ${formatAED(payroll.annualTotalAed)} a year`}
          actions={
            <ButtonLink
              href={`${withParams("/ceo/finance", sp, { salaries: showSalaries ? undefined : "show" })}#payroll`}
              size="sm"
              variant={showSalaries ? "secondary" : "outline"}
              leadingIcon={showSalaries ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              scroll={false}
            >
              {showSalaries ? "Hide individual salaries" : "Show individual salaries"}
            </ButtonLink>
          }
        />
        <ChartGrid layout="2">
          <ChartCard
            title="Monthly payroll by department"
            subtitle="Salary + allowances. Teams of one are combined."
            table={{
              columns: [
                { key: "department", header: "Department", strong: true },
                { key: "headcount", header: "People", format: "number" },
                { key: "monthlySalaryAed", header: "Salaries", format: "aed" },
                { key: "monthlyAllowancesAed", header: "Allowances", format: "aed" },
                { key: "monthlyTotalAed", header: "Total", format: "aed" },
              ],
              rows: departments.map((d) => ({ id: d.department, ...d })),
              totals: {
                headcount: payroll.headcount,
                monthlySalaryAed: payroll.monthlySalaryAed,
                monthlyAllowancesAed: payroll.monthlyAllowancesAed,
                monthlyTotalAed: payroll.monthlyTotalAed,
              },
            }}
          >
            <BarChart
              ariaLabel="Monthly payroll cost by department"
              data={departments.map((d) => ({ department: d.department, total: d.monthlyTotalAed }))}
              categoryKey="department"
              orientation="bars"
              valueFormat="aedCompact"
              categoryWidth={110}
              series={[{ key: "total", label: "Monthly total", slot: 3 }]}
            />
          </ChartCard>
          <Card>
            <CardHeader title="Headcount and cost" subtitle="Active employees, monthly" />
            <div className="mt-4 border-t border-line">
              <Table
                caption="Payroll by department"
                dense
                columns={[
                  { key: "department", header: "Department", strong: true },
                  { key: "headcount", header: "People", format: "number" },
                  { key: "avg", header: "Average", format: "aed", hideBelow: "sm" },
                  { key: "monthlyTotalAed", header: "Monthly total", format: "aed" },
                ]}
                rows={departments.map((d) => ({ id: d.department, ...d, avg: d.headcount >= 2 ? r2(d.monthlyTotalAed / d.headcount) : null }))}
                initialSort={{ key: "monthlyTotalAed", dir: "desc" }}
                totals={{ headcount: payroll.headcount, monthlyTotalAed: payroll.monthlyTotalAed }}
              />
            </div>
          </Card>
        </ChartGrid>
        {employees ? (
          <Card className="mt-4">
            <CardHeader title="Individual salaries" subtitle="Confidential. Shown because you asked; hide again when done." />
            <div className="mt-4 border-t border-line">
              <Table
                caption="Individual salaries, active employees"
                maxHeight={520}
                columns={[
                  { key: "name", header: "Employee", strong: true },
                  { key: "department", header: "Department", hideBelow: "sm" },
                  { key: "jobTitle", header: "Role", hideBelow: "md" },
                  { key: "monthlySalaryAed", header: "Salary", format: "aed", hideBelow: "lg" },
                  { key: "allowancesAed", header: "Allowances", format: "aed", hideBelow: "lg" },
                  { key: "monthlyTotalAed", header: "Monthly total", format: "aed" },
                ]}
                rows={activeEmployees.map((e) => ({ ...e }))}
                initialSort={{ key: "monthlyTotalAed", dir: "desc" }}
                totals={{
                  monthlySalaryAed: r2(activeEmployees.reduce((s, e) => s + e.monthlySalaryAed, 0)),
                  allowancesAed: r2(activeEmployees.reduce((s, e) => s + e.allowancesAed, 0)),
                  monthlyTotalAed: r2(activeEmployees.reduce((s, e) => s + e.monthlyTotalAed, 0)),
                }}
              />
            </div>
          </Card>
        ) : null}
      </section>
    </Stack>
  );
}
