import { Boxes, PackageCheck, PackageX, Truck } from "lucide-react";
import { requireUser } from "@/lib/auth";
import {
  getDataAsOf,
  getErpSummary,
  getIncomingStock,
  getLateDeliveries,
  getOrdersByMonth,
  getOrdersByStatus,
  getOrdersWaitingStock,
  getPurchaseOrderSummary,
  getStockBelowReorder,
  getTopProducts,
} from "@/lib/data";
import { BarChart, ChartCard, DonutChart, LineChart } from "@/components/charts";
import {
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
  dateRangeFromSearchParams,
  formatAED,
  formatDateRange,
  formatNumber,
  formatPercent,
} from "@/components/ui";
import { clip, humanize, type SearchParams } from "@/components/ceo/params";
import { ExportButton } from "@/components/extras/ExportButton";

export const metadata = { title: "Operations" };

const STATUS_SLOT: Record<string, number> = { delivered: 1, to_deliver: 3, waiting_stock: 2 };
const r2 = (n: number) => Math.round(n * 100) / 100;

export default async function CeoOperationsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requireUser(["ceo"]);
  const sp = await searchParams;
  const asOf = await getDataAsOf();
  const range = dateRangeFromSearchParams(sp, asOf, "12m");
  const f = { from: range.from ?? undefined, to: range.to };

  const [erp, byStatus, byMonth, late, waiting, lowStock, incoming, po, top] = await Promise.all([
    getErpSummary(user),
    getOrdersByStatus(user, f),
    getOrdersByMonth(user, f),
    getLateDeliveries(user, f),
    getOrdersWaitingStock(user),
    getStockBelowReorder(user),
    getIncomingStock(user),
    getPurchaseOrderSummary(user, f),
    getTopProducts(user, { ...f, limit: 8, by: "revenue" }),
  ]);

  const periodLabel = range.from ? formatDateRange(range.from, range.to) : "All time";
  const ordersInRange = byStatus.reduce((s, r) => s + r.count, 0);
  const openPoTotal = r2(po.open.reduce((s, p) => s + p.amountTotalAed, 0));

  return (
    <Stack>
      <PageHeader
        eyebrow="Operations · ERP"
        title="Orders, delivery and stock"
        description={`Order and delivery charts cover ${periodLabel} (order date; delivery performance by promised date). Stock and open orders are the current snapshot.`}
        actions={
          <FilterBar>
            <DateRangePicker asOf={asOf} defaultPreset="12m" />
            <ExportButton dataset="orders" label="Export orders" params={{ from: range.from, to: range.to }} />
            <ExportButton dataset="stock" label="Export stock" />
          </FilterBar>
        }
      />

      <KpiGrid>
        <StatTile
          label="Open sales orders"
          value={erp.openOrders}
          format="number"
          icon={<Truck />}
          hint={`${formatAED(erp.openOrdersAmountAed)} · ${formatNumber(erp.openPastPromised)} past promised date`}
          href="#late"
        />
        <StatTile
          label="Waiting on stock"
          value={erp.waitingStockOrders}
          format="number"
          icon={<PackageX />}
          hint={`${formatNumber(waiting.length)} SKUs short`}
          href="#waiting"
        />
        <StatTile
          label="On-time delivery"
          value={late.onTimeRate}
          format="percent"
          icon={<PackageCheck />}
          hint={`${formatNumber(late.deliveredLate)} of ${formatNumber(late.delivered)} late · avg ${late.avgDaysLate ?? "–"} days`}
          href="#late"
        />
        <StatTile
          label="Inventory value"
          value={erp.inventoryValueAed}
          format="aed"
          icon={<Boxes />}
          hint={`at cost · ${formatNumber(erp.skusAtOrBelowReorder)} SKUs at or below reorder`}
          href="#reorder"
        />
      </KpiGrid>

      <ChartGrid layout="2-1">
        <ChartCard
          title="Sales orders by month"
          subtitle="Order value incl. VAT, by order date"
          table={{
            columns: [
              { key: "month", header: "Month", format: "month" },
              { key: "orders", header: "Orders", format: "number" },
              { key: "amountTotalAed", header: "Value", format: "aed" },
            ],
            rows: byMonth.map((m) => ({ id: m.month, ...m })),
            totals: { orders: ordersInRange, amountTotalAed: r2(byMonth.reduce((s, m) => s + m.amountTotalAed, 0)) },
          }}
        >
          <BarChart
            ariaLabel="Sales order value by month"
            data={byMonth.map((m) => ({ month: m.month, amount: m.amountTotalAed }))}
            categoryKey="month"
            categoryFormat="monthShort"
            valueFormat="aed"
            series={[{ key: "amount", label: "Order value", slot: 1 }]}
          />
        </ChartCard>
        <ChartCard title="Orders by status" subtitle={`${formatNumber(ordersInRange)} orders placed ${periodLabel}`}>
          <DonutChart
            ariaLabel="Sales orders by status"
            data={byStatus.map((s) => ({ name: humanize(s.status), value: s.count, slot: STATUS_SLOT[s.status] }))}
            valueFormat="number"
            centerLabel="Orders"
            centerValue={formatNumber(ordersInRange)}
            legendPosition="bottom"
            size={180}
          />
        </ChartCard>
      </ChartGrid>

      <section id="late" className="scroll-mt-24">
        <SectionHeader
          title="Delivery performance"
          description={`${formatNumber(late.openOverdue)} open orders are past their promised date (${formatAED(late.openOverdueAmountAed)}).`}
        />
        <ChartGrid layout="1-2">
          <ChartCard
            title="On-time rate by month"
            subtitle="Delivered orders, by promised month"
            table={{
              columns: [
                { key: "month", header: "Month", format: "month" },
                { key: "delivered", header: "Delivered", format: "number" },
                { key: "late", header: "Late", format: "number" },
                { key: "onTimeRate", header: "On time", format: "percent" },
              ],
              rows: late.byMonth.map((m) => ({ id: m.month, ...m })),
            }}
          >
            <LineChart
              ariaLabel="Share of orders delivered on time by promised month"
              data={late.byMonth.map((m) => ({ month: m.month, onTimeRate: m.onTimeRate }))}
              xKey="month"
              valueFormat="percent"
              series={[{ key: "onTimeRate", label: "On time", slot: 1 }]}
            />
          </ChartCard>
          <Card>
            <CardHeader title="Latest and open-overdue orders" subtitle="Open orders past promise, then the latest late deliveries" />
            <div className="mt-4 border-t border-line">
              <Table
                caption="Late sales orders"
                dense
                maxHeight={360}
                columns={[
                  { key: "id", header: "Order", strong: true },
                  { key: "customerName", header: "Customer", hideBelow: "md" },
                  { key: "promisedDate", header: "Promised", format: "date", hideBelow: "sm" },
                  { key: "state", header: "Status" },
                  { key: "daysLate", header: "Days late", format: "number" },
                  { key: "amountTotalAed", header: "Value", format: "aed", hideBelow: "lg" },
                ]}
                rows={late.worst.map((o) => ({
                  id: o.id,
                  customerName: o.customerName,
                  promisedDate: o.promisedDate,
                  state: o.status,
                  daysLate: o.daysLate,
                  amountTotalAed: o.amountTotalAed,
                  display: {
                    state:
                      o.status === "delivered" ? (
                        <StatusBadge status="warning">Delivered late</StatusBadge>
                      ) : (
                        <StatusBadge status="critical">{humanize(o.status)}</StatusBadge>
                      ),
                  },
                }))}
                empty={{ title: "No late orders" }}
              />
            </div>
          </Card>
        </ChartGrid>
      </section>

      <Card id="waiting" className="scroll-mt-24">
        <CardHeader title="Orders waiting on stock" subtitle={`${formatNumber(erp.waitingStockOrders)} orders, grouped by the SKU they wait for (an order with two short SKUs counts under both)`} />
        <div className="mt-4 border-t border-line">
          <Table
            caption="Orders waiting on stock by SKU"
            maxHeight={440}
            columns={[
              { key: "sku", header: "SKU", strong: true },
              { key: "productName", header: "Product", hideBelow: "md" },
              { key: "orders", header: "Orders", format: "number" },
              { key: "quantity", header: "Qty needed", format: "number" },
              { key: "onHand", header: "On hand", format: "number", hideBelow: "sm" },
              { key: "incomingQty", header: "Incoming", format: "number", hideBelow: "sm" },
              { key: "nextIncomingDate", header: "Next ETA", format: "date", hideBelow: "lg" },
              { key: "lineAmountAed", header: "Order value", format: "aed", hideBelow: "lg" },
            ]}
            rows={waiting.map((w) => ({ id: w.sku, ...w }))}
            initialSort={{ key: "orders", dir: "desc" }}
            empty={{ title: "No orders waiting on stock" }}
          />
        </div>
      </Card>

      <ChartGrid layout="1">
        <Card id="reorder" className="scroll-mt-24">
          <CardHeader title="Stock at or below reorder level" subtitle={`${formatNumber(lowStock.length)} active SKUs, biggest shortfall first`} />
          <div className="mt-4 border-t border-line">
            <Table
              caption="Stock at or below reorder level"
              dense
              maxHeight={420}
              columns={[
                { key: "sku", header: "SKU", strong: true },
                { key: "name", header: "Product", hideBelow: "md" },
                { key: "onHand", header: "On hand", format: "number" },
                { key: "reorderLevel", header: "Reorder at", format: "number", hideBelow: "sm" },
                { key: "incomingQty", header: "Incoming", format: "number" },
                { key: "nextIncomingDate", header: "ETA", format: "date", hideBelow: "lg" },
              ]}
              rows={lowStock.map((s) => ({ id: s.sku, ...s }))}
              empty={{ title: "All SKUs above reorder level" }}
            />
          </div>
        </Card>
        <Card>
          <CardHeader title="Incoming stock" subtitle="Lines on purchase orders not yet received, by expected date" />
          <div className="mt-4 border-t border-line">
            <Table
              caption="Incoming stock"
              dense
              maxHeight={420}
              columns={[
                { key: "poId", header: "PO", strong: true },
                { key: "sku", header: "SKU" },
                { key: "supplierName", header: "Supplier", hideBelow: "lg" },
                { key: "quantity", header: "Qty", format: "number" },
                { key: "expectedDate", header: "Expected", format: "date" },
                { key: "flag", header: "Status", hideBelow: "sm" },
              ]}
              rows={incoming.map((l, i) => ({
                id: `${l.poId}-${l.sku}-${i}`,
                ...l,
                flag: l.overdue ? "late" : "on track",
                display: { flag: l.overdue ? <StatusBadge status="serious">Late</StatusBadge> : <StatusBadge status="good">On track</StatusBadge> },
              }))}
              empty={{ title: "No stock on order" }}
            />
          </div>
        </Card>
      </ChartGrid>

      <section>
        <SectionHeader
          title="Purchasing"
          description={`${formatNumber(po.open.length)} open purchase orders · ${formatAED(openPoTotal)}. Supplier totals cover POs ordered ${periodLabel}.`}
        />
        <ChartGrid layout="1">
          <Card>
            <CardHeader title="Open purchase orders" subtitle="Not yet received, any order date" />
            <div className="mt-4 border-t border-line">
              <Table
                caption="Open purchase orders"
                dense
                columns={[
                  { key: "id", header: "PO", strong: true },
                  { key: "supplierName", header: "Supplier", hideBelow: "sm" },
                  { key: "expectedDate", header: "Expected", format: "date" },
                  { key: "status", header: "Status", hideBelow: "md" },
                  { key: "amountTotalAed", header: "Amount", format: "aed" },
                ]}
                rows={po.open.map((p) => ({ ...p, status: humanize(p.status) }))}
                totals={{ amountTotalAed: openPoTotal }}
                empty={{ title: "No open purchase orders" }}
              />
            </div>
          </Card>
          <Card>
            <CardHeader title="Suppliers" subtitle={`Purchase orders placed ${periodLabel}`} />
            <div className="mt-4 border-t border-line">
              <Table
                caption="Suppliers"
                dense
                columns={[
                  { key: "supplierName", header: "Supplier", strong: true },
                  { key: "country", header: "Country", hideBelow: "md" },
                  { key: "leadTimeDays", header: "Lead time (d)", format: "number", hideBelow: "lg" },
                  { key: "count", header: "POs", format: "number" },
                  { key: "openCount", header: "Open", format: "number", hideBelow: "sm" },
                  { key: "amountAed", header: "Amount", format: "aed" },
                ]}
                rows={po.bySupplier.map((s, i) => ({ id: s.supplierId ?? `s${i}`, ...s }))}
                initialSort={{ key: "amountAed", dir: "desc" }}
                empty={{ title: "No purchase orders in this period" }}
              />
            </div>
          </Card>
        </ChartGrid>
      </section>

      <ChartCard
        title="Top products by revenue"
        subtitle={`Sales-order lines excl. VAT, ${periodLabel}`}
        table={{
          columns: [
            { key: "name", header: "Product", strong: true },
            { key: "quantity", header: "Units", format: "number" },
            { key: "revenueAed", header: "Revenue", format: "aed" },
            { key: "grossMarginAed", header: "Gross margin", format: "aed" },
            { key: "marginPct", header: "Margin %", format: "percent" },
          ],
          rows: top.map((p) => ({ id: p.sku, ...p, name: `${p.sku} ${p.name ?? ""}`.trim() })),
        }}
        footer={top.length ? `Best margin in the top ${top.length}: ${formatPercent(Math.max(...top.map((p) => p.marginPct ?? 0)))}` : undefined}
      >
        <BarChart
          ariaLabel="Top products by revenue"
          data={top.map((p) => ({ name: clip(p.name ?? p.sku), revenue: p.revenueAed }))}
          categoryKey="name"
          orientation="bars"
          valueFormat="aedCompact"
          categoryWidth={190}
          series={[{ key: "revenue", label: "Revenue", slot: 1 }]}
        />
      </ChartCard>
    </Stack>
  );
}
