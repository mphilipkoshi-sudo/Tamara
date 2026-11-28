import "server-only";

import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { assertAccess, type SessionUser } from "@/lib/contracts";
import { products, purchaseOrderLines, purchaseOrders, salesOrderLines, salesOrders, suppliers } from "@/lib/db/schema";
import { type DateRange, type IsoDate, type Month, dataAsOf, getDb, n, r2, rangeConds, ratio } from "./_shared";

// Domain "erp" (CEO only). from/to filter sales_orders.order_date unless stated otherwise.

export interface OrderStatusRow {
  status: string; // delivered | to_deliver | waiting_stock
  count: number;
  amountTotalAed: number; // incl. VAT
  amountUntaxedAed: number;
}

export async function getOrdersByStatus(user: SessionUser, f: DateRange = {}): Promise<OrderStatusRow[]> {
  assertAccess(user, "erp");
  const db = await getDb();
  const rows = await db
    .select({
      status: salesOrders.status,
      count: sql<number>`count(*)`,
      total: sql<number>`coalesce(sum(${salesOrders.amountTotalAed}), 0)`,
      untaxed: sql<number>`coalesce(sum(${salesOrders.amountUntaxedAed}), 0)`,
    })
    .from(salesOrders)
    .where(and(...rangeConds(salesOrders.orderDate, f)))
    .groupBy(salesOrders.status)
    .orderBy(desc(sql`count(*)`));
  return rows.map((r) => ({ status: r.status, count: n(r.count), amountTotalAed: r2(r.total), amountUntaxedAed: r2(r.untaxed) }));
}

export interface ErpSummary {
  asOf: IsoDate;
  orders: number;
  openOrders: number; // not delivered
  openOrdersAmountAed: number;
  waitingStockOrders: number;
  openPastPromised: number; // open and promised_date < asOf
  inventoryValueAed: number; // SUM(on_hand * unit_cost_aed)
  skusAtOrBelowReorder: number;
  openPurchaseOrders: number;
  openPurchaseOrdersAmountAed: number;
}

export async function getErpSummary(user: SessionUser): Promise<ErpSummary> {
  assertAccess(user, "erp");
  const db = await getDb();
  const asOf = await dataAsOf();
  const [so] = await db
    .select({
      orders: sql<number>`count(*)`,
      open: sql<number>`coalesce(sum(case when ${salesOrders.status} <> 'delivered' then 1 else 0 end), 0)`,
      openAmt: sql<number>`coalesce(sum(case when ${salesOrders.status} <> 'delivered' then ${salesOrders.amountTotalAed} end), 0)`,
      waiting: sql<number>`coalesce(sum(case when ${salesOrders.status} = 'waiting_stock' then 1 else 0 end), 0)`,
      past: sql<number>`coalesce(sum(case when ${salesOrders.status} <> 'delivered' and ${salesOrders.promisedDate} < ${asOf} then 1 else 0 end), 0)`,
    })
    .from(salesOrders);
  const [inv] = await db
    .select({
      value: sql<number>`coalesce(sum(${products.onHand} * ${products.unitCostAed}), 0)`,
      low: sql<number>`coalesce(sum(case when ${products.onHand} <= ${products.reorderLevel} then 1 else 0 end), 0)`,
    })
    .from(products)
    .where(eq(products.active, true));
  const [po] = await db
    .select({ c: sql<number>`count(*)`, a: sql<number>`coalesce(sum(${purchaseOrders.amountTotalAed}), 0)` })
    .from(purchaseOrders)
    .where(sql`${purchaseOrders.status} <> 'received'`);
  return {
    asOf,
    orders: n(so.orders),
    openOrders: n(so.open),
    openOrdersAmountAed: r2(so.openAmt),
    waitingStockOrders: n(so.waiting),
    openPastPromised: n(so.past),
    inventoryValueAed: r2(inv.value),
    skusAtOrBelowReorder: n(inv.low),
    openPurchaseOrders: n(po.c),
    openPurchaseOrdersAmountAed: r2(po.a),
  };
}

export interface LateDeliveryMonth {
  month: Month; // month of promised_date
  delivered: number;
  late: number;
  onTimeRate: number | null;
  avgDaysLate: number | null; // over late orders only
}

export interface LateOrderRow {
  id: string;
  customerId: string | null;
  customerName: string | null;
  orderDate: IsoDate;
  promisedDate: IsoDate | null;
  deliveredDate: IsoDate | null;
  status: string;
  amountTotalAed: number;
  daysLate: number; // delivered: delivered - promised; open: asOf - promised
}

export interface LateDeliveries {
  asOf: IsoDate;
  delivered: number;
  deliveredLate: number;
  onTimeRate: number | null;
  avgDaysLate: number | null;
  /** open (not delivered) orders whose promised_date is before asOf */
  openOverdue: number;
  openOverdueAmountAed: number;
  byMonth: LateDeliveryMonth[];
  /** worst 20 late deliveries + all open overdue, by daysLate desc */
  worst: LateOrderRow[];
}

/**
 * Promised vs delivered. "Late" = delivered_date > promised_date (whole days).
 * from/to filter on promised_date.
 */
export async function getLateDeliveries(user: SessionUser, f: DateRange = {}): Promise<LateDeliveries> {
  assertAccess(user, "erp");
  const db = await getDb();
  const asOf = await dataAsOf();
  const period = rangeConds(salesOrders.promisedDate, f);
  const daysLate = sql<number>`cast(julianday(${salesOrders.deliveredDate}) - julianday(${salesOrders.promisedDate}) as integer)`;
  const isLate = sql`${salesOrders.deliveredDate} > ${salesOrders.promisedDate}`;
  const byMonth = await db
    .select({
      month: sql<string>`substr(${salesOrders.promisedDate}, 1, 7)`,
      delivered: sql<number>`count(*)`,
      late: sql<number>`coalesce(sum(case when ${isLate} then 1 else 0 end), 0)`,
      lateDays: sql<number>`coalesce(sum(case when ${isLate} then ${daysLate} end), 0)`,
    })
    .from(salesOrders)
    .where(and(eq(salesOrders.status, "delivered"), sql`${salesOrders.deliveredDate} is not null`, ...period))
    .groupBy(sql`substr(${salesOrders.promisedDate}, 1, 7)`)
    .orderBy(sql`substr(${salesOrders.promisedDate}, 1, 7)`);
  const [open] = await db
    .select({ c: sql<number>`count(*)`, a: sql<number>`coalesce(sum(${salesOrders.amountTotalAed}), 0)` })
    .from(salesOrders)
    .where(and(sql`${salesOrders.status} <> 'delivered'`, sql`${salesOrders.promisedDate} < ${asOf}`, ...period));

  const cols = {
    id: salesOrders.id,
    customerId: salesOrders.customerId,
    customerName: salesOrders.customerName,
    orderDate: salesOrders.orderDate,
    promisedDate: salesOrders.promisedDate,
    deliveredDate: salesOrders.deliveredDate,
    status: salesOrders.status,
    amountTotalAed: salesOrders.amountTotalAed,
  };
  const lateRows = await db
    .select({ ...cols, daysLate })
    .from(salesOrders)
    .where(and(eq(salesOrders.status, "delivered"), isLate, ...period))
    .orderBy(desc(daysLate))
    .limit(20);
  const openDays = sql<number>`cast(julianday(${asOf}) - julianday(${salesOrders.promisedDate}) as integer)`;
  const openRows = await db
    .select({ ...cols, daysLate: openDays })
    .from(salesOrders)
    .where(and(sql`${salesOrders.status} <> 'delivered'`, sql`${salesOrders.promisedDate} < ${asOf}`, ...period))
    .orderBy(desc(openDays));

  const delivered = byMonth.reduce((s, r) => s + n(r.delivered), 0);
  const late = byMonth.reduce((s, r) => s + n(r.late), 0);
  const lateDays = byMonth.reduce((s, r) => s + n(r.lateDays), 0);
  return {
    asOf,
    delivered,
    deliveredLate: late,
    onTimeRate: ratio(delivered - late, delivered),
    avgDaysLate: late ? Math.round((lateDays / late) * 10) / 10 : null,
    openOverdue: n(open.c),
    openOverdueAmountAed: r2(open.a),
    byMonth: byMonth.map((r) => ({
      month: r.month,
      delivered: n(r.delivered),
      late: n(r.late),
      onTimeRate: ratio(n(r.delivered) - n(r.late), n(r.delivered)),
      avgDaysLate: n(r.late) ? Math.round((n(r.lateDays) / n(r.late)) * 10) / 10 : null,
    })),
    worst: [...openRows, ...lateRows]
      .map((r) => ({ ...r, amountTotalAed: r2(r.amountTotalAed), daysLate: n(r.daysLate) }))
      .sort((a, b) => b.daysLate - a.daysLate),
  };
}

export interface OpenOrderRow extends LateOrderRow {
  salespersonId: string | null;
  dealId: string | null;
  skus: string[];
}

/** Open (not delivered) sales orders; daysLate = asOf - promised (negative = not yet due). */
export async function listOpenOrders(user: SessionUser, f: { status?: "to_deliver" | "waiting_stock" } = {}): Promise<OpenOrderRow[]> {
  assertAccess(user, "erp");
  const db = await getDb();
  const asOf = await dataAsOf();
  const rows = await db
    .select({
      id: salesOrders.id,
      customerId: salesOrders.customerId,
      customerName: salesOrders.customerName,
      orderDate: salesOrders.orderDate,
      promisedDate: salesOrders.promisedDate,
      deliveredDate: salesOrders.deliveredDate,
      status: salesOrders.status,
      amountTotalAed: salesOrders.amountTotalAed,
      salespersonId: salesOrders.salespersonId,
      dealId: salesOrders.dealId,
      daysLate: sql<number>`cast(julianday(${asOf}) - julianday(${salesOrders.promisedDate}) as integer)`,
      skus: sql<string>`(select group_concat(distinct l.sku) from sales_order_lines l where l.order_id = sales_orders.id)`,
    })
    .from(salesOrders)
    .where(and(sql`${salesOrders.status} <> 'delivered'`, f.status ? eq(salesOrders.status, f.status) : undefined))
    .orderBy(asc(salesOrders.promisedDate));
  return rows.map((r) => ({ ...r, amountTotalAed: r2(r.amountTotalAed), daysLate: n(r.daysLate), skus: r.skus ? r.skus.split(",") : [] }));
}

export interface WaitingStockRow {
  sku: string;
  productName: string | null;
  orders: number;
  quantity: number;
  lineAmountAed: number; // SUM(line_total_aed), excl. VAT
  onHand: number | null;
  incomingQty: number; // open PO quantity for the sku
  nextIncomingDate: IsoDate | null;
}

/** Orders in status waiting_stock, grouped by the SKUs on them (an order with 2 SKUs counts under both). */
export async function getOrdersWaitingStock(user: SessionUser): Promise<WaitingStockRow[]> {
  assertAccess(user, "erp");
  const db = await getDb();
  const rows = await db
    .select({
      sku: salesOrderLines.sku,
      productName: sql<string | null>`max(${salesOrderLines.productName})`,
      orders: sql<number>`count(distinct ${salesOrderLines.orderId})`,
      quantity: sql<number>`coalesce(sum(${salesOrderLines.quantity}), 0)`,
      amount: sql<number>`coalesce(sum(${salesOrderLines.lineTotalAed}), 0)`,
    })
    .from(salesOrderLines)
    .innerJoin(salesOrders, eq(salesOrders.id, salesOrderLines.orderId))
    .where(eq(salesOrders.status, "waiting_stock"))
    .groupBy(salesOrderLines.sku)
    .orderBy(desc(sql`count(distinct ${salesOrderLines.orderId})`));
  const incoming = await incomingBySku(rows.map((r) => r.sku));
  const prods = rows.length
    ? await db.select({ sku: products.sku, onHand: products.onHand }).from(products).where(inArray(products.sku, rows.map((r) => r.sku)))
    : [];
  const onHand = new Map(prods.map((p) => [p.sku, p.onHand]));
  return rows.map((r) => ({
    sku: r.sku,
    productName: r.productName,
    orders: n(r.orders),
    quantity: n(r.quantity),
    lineAmountAed: r2(r.amount),
    onHand: onHand.get(r.sku) ?? null,
    incomingQty: incoming.get(r.sku)?.qty ?? 0,
    nextIncomingDate: incoming.get(r.sku)?.next ?? null,
  }));
}

async function incomingBySku(skus?: string[]) {
  const db = await getDb();
  const rows = await db
    .select({
      sku: purchaseOrderLines.sku,
      qty: sql<number>`coalesce(sum(${purchaseOrderLines.quantity}), 0)`,
      next: sql<string | null>`min(${purchaseOrders.expectedDate})`,
    })
    .from(purchaseOrderLines)
    .innerJoin(purchaseOrders, eq(purchaseOrders.id, purchaseOrderLines.orderId))
    // quantity > 0: the ERP has PO lines with quantity 0 (e.g. PO-00171 / TT-1001) that bring no stock
    .where(and(sql`${purchaseOrders.status} <> 'received'`, sql`${purchaseOrderLines.quantity} > 0`, skus ? (skus.length ? inArray(purchaseOrderLines.sku, skus) : sql`0`) : undefined))
    .groupBy(purchaseOrderLines.sku);
  return new Map(rows.map((r) => [r.sku, { qty: n(r.qty), next: r.next }]));
}

export interface StockRow {
  sku: string;
  name: string;
  category: string | null;
  supplierId: string | null;
  supplierName: string | null;
  onHand: number;
  reorderLevel: number;
  shortfall: number; // reorderLevel - onHand (>= 0)
  unitCostAed: number;
  listPriceAed: number;
  /** from open purchase orders (status <> received) */
  incomingQty: number;
  nextIncomingDate: IsoDate | null;
  /** product-level incoming fields from the ERP (only some products have them) */
  productIncomingQty: number | null;
  productIncomingEta: IsoDate | null;
  leadTimeDays: number | null;
}

/** Active products with on_hand <= reorder_level ("at or below reorder point"), biggest shortfall first. */
export async function getStockBelowReorder(user: SessionUser): Promise<StockRow[]> {
  assertAccess(user, "erp");
  return stockRows(true);
}

/** Every product with stock and incoming info (inventory table). */
export async function listProducts(user: SessionUser): Promise<StockRow[]> {
  assertAccess(user, "erp");
  return stockRows(false);
}

async function stockRows(lowOnly: boolean): Promise<StockRow[]> {
  const db = await getDb();
  const rows = await db
    .select({
      sku: products.sku,
      name: products.name,
      category: products.category,
      supplierId: products.supplierId,
      supplierName: suppliers.name,
      onHand: products.onHand,
      reorderLevel: products.reorderLevel,
      unitCostAed: products.unitCostAed,
      listPriceAed: products.listPriceAed,
      productIncomingQty: products.incomingQty,
      productIncomingEta: products.incomingEta,
      leadTimeDays: suppliers.leadTimeDays,
    })
    .from(products)
    .leftJoin(suppliers, eq(suppliers.id, products.supplierId))
    .where(and(eq(products.active, true), lowOnly ? sql`${products.onHand} <= ${products.reorderLevel}` : undefined))
    .orderBy(lowOnly ? desc(sql`${products.reorderLevel} - ${products.onHand}`) : asc(products.sku));
  const inc = await incomingBySku();
  return rows.map((r) => ({
    ...r,
    shortfall: Math.max(0, r.reorderLevel - r.onHand),
    incomingQty: inc.get(r.sku)?.qty ?? 0,
    nextIncomingDate: inc.get(r.sku)?.next ?? null,
  }));
}

export interface IncomingStockRow {
  poId: string;
  supplierId: string | null;
  supplierName: string | null;
  orderDate: IsoDate;
  expectedDate: IsoDate | null;
  status: string;
  note: string | null;
  sku: string;
  productName: string | null;
  quantity: number;
  lineTotalAed: number;
  /** expectedDate < asOf */
  overdue: boolean;
}

/** Lines (quantity > 0) of purchase orders not yet received, by expected date. POs with no/zero lines still appear in getPurchaseOrderSummary().open. */
export async function getIncomingStock(user: SessionUser): Promise<IncomingStockRow[]> {
  assertAccess(user, "erp");
  const db = await getDb();
  const asOf = await dataAsOf();
  const rows = await db
    .select({
      poId: purchaseOrders.id,
      supplierId: purchaseOrders.supplierId,
      supplierName: purchaseOrders.supplierName,
      orderDate: purchaseOrders.orderDate,
      expectedDate: purchaseOrders.expectedDate,
      status: purchaseOrders.status,
      note: purchaseOrders.note,
      sku: purchaseOrderLines.sku,
      productName: products.name,
      quantity: purchaseOrderLines.quantity,
      lineTotalAed: purchaseOrderLines.lineTotalAed,
    })
    .from(purchaseOrderLines)
    .innerJoin(purchaseOrders, eq(purchaseOrders.id, purchaseOrderLines.orderId))
    .leftJoin(products, eq(products.sku, purchaseOrderLines.sku))
    .where(and(sql`${purchaseOrders.status} <> 'received'`, sql`${purchaseOrderLines.quantity} > 0`))
    .orderBy(asc(purchaseOrders.expectedDate), asc(purchaseOrders.id));
  return rows.map((r) => ({ ...r, lineTotalAed: r2(r.lineTotalAed), overdue: !!r.expectedDate && r.expectedDate < asOf }));
}

export interface TopProductRow {
  sku: string;
  name: string | null;
  category: string | null;
  orders: number;
  quantity: number;
  revenueAed: number; // SUM(line_total_aed), excl. VAT
  costAed: number; // SUM(quantity * line unit_cost_aed)
  grossMarginAed: number;
  marginPct: number | null;
}

/** Products ranked from sales-order lines (all statuses). from/to on order_date. */
export async function getTopProducts(
  user: SessionUser,
  f: DateRange & { limit?: number; by?: "revenue" | "quantity" | "margin" } = {},
): Promise<TopProductRow[]> {
  assertAccess(user, "erp");
  const db = await getDb();
  const rev = sql<number>`coalesce(sum(${salesOrderLines.lineTotalAed}), 0)`;
  const cost = sql<number>`coalesce(sum(${salesOrderLines.quantity} * ${salesOrderLines.unitCostAed}), 0)`;
  const qty = sql<number>`coalesce(sum(${salesOrderLines.quantity}), 0)`;
  const order = f.by === "quantity" ? qty : f.by === "margin" ? sql`${rev} - ${cost}` : rev;
  const rows = await db
    .select({
      sku: salesOrderLines.sku,
      name: sql<string | null>`coalesce(max(${products.name}), max(${salesOrderLines.productName}))`,
      category: sql<string | null>`max(${products.category})`,
      orders: sql<number>`count(distinct ${salesOrderLines.orderId})`,
      quantity: qty,
      revenue: rev,
      cost,
    })
    .from(salesOrderLines)
    .innerJoin(salesOrders, eq(salesOrders.id, salesOrderLines.orderId))
    .leftJoin(products, eq(products.sku, salesOrderLines.sku))
    .where(and(...rangeConds(salesOrders.orderDate, f)))
    .groupBy(salesOrderLines.sku)
    .orderBy(desc(order))
    .limit(Math.min(200, Math.max(1, f.limit ?? 10)));
  return rows.map((r) => {
    const revenue = r2(r.revenue), c = r2(r.cost);
    return {
      sku: r.sku,
      name: r.name,
      category: r.category,
      orders: n(r.orders),
      quantity: n(r.quantity),
      revenueAed: revenue,
      costAed: c,
      grossMarginAed: r2(revenue - c),
      marginPct: ratio(revenue - c, revenue),
    };
  });
}

export interface PurchaseOrderSummary {
  byStatus: { status: string; count: number; amountAed: number }[];
  bySupplier: {
    supplierId: string | null;
    supplierName: string | null;
    country: string | null;
    leadTimeDays: number | null;
    paymentTermsDays: number | null;
    count: number;
    amountAed: number;
    openCount: number;
    openAmountAed: number;
  }[];
  open: {
    id: string;
    supplierName: string | null;
    orderDate: IsoDate;
    expectedDate: IsoDate | null;
    status: string;
    amountTotalAed: number;
    lineCount: number;
    note: string | null;
  }[];
}

/** Purchase orders by status and supplier, plus the list of open (not received) POs. from/to on PO order_date. */
export async function getPurchaseOrderSummary(user: SessionUser, f: DateRange = {}): Promise<PurchaseOrderSummary> {
  assertAccess(user, "erp");
  const db = await getDb();
  const period = rangeConds(purchaseOrders.orderDate, f);
  const isOpen = sql`${purchaseOrders.status} <> 'received'`;
  const byStatus = await db
    .select({ status: purchaseOrders.status, count: sql<number>`count(*)`, amount: sql<number>`coalesce(sum(${purchaseOrders.amountTotalAed}), 0)` })
    .from(purchaseOrders)
    .where(and(...period))
    .groupBy(purchaseOrders.status);
  const bySupplier = await db
    .select({
      supplierId: purchaseOrders.supplierId,
      supplierName: sql<string | null>`coalesce(max(${suppliers.name}), max(${purchaseOrders.supplierName}))`,
      country: sql<string | null>`max(${suppliers.country})`,
      leadTimeDays: sql<number | null>`max(${suppliers.leadTimeDays})`,
      paymentTermsDays: sql<number | null>`max(${suppliers.paymentTermsDays})`,
      count: sql<number>`count(*)`,
      amount: sql<number>`coalesce(sum(${purchaseOrders.amountTotalAed}), 0)`,
      openCount: sql<number>`coalesce(sum(case when ${isOpen} then 1 else 0 end), 0)`,
      openAmount: sql<number>`coalesce(sum(case when ${isOpen} then ${purchaseOrders.amountTotalAed} end), 0)`,
    })
    .from(purchaseOrders)
    .leftJoin(suppliers, eq(suppliers.id, purchaseOrders.supplierId))
    .where(and(...period))
    .groupBy(purchaseOrders.supplierId)
    .orderBy(desc(sql`coalesce(sum(${purchaseOrders.amountTotalAed}), 0)`));
  const open = await db
    .select({
      id: purchaseOrders.id,
      supplierName: purchaseOrders.supplierName,
      orderDate: purchaseOrders.orderDate,
      expectedDate: purchaseOrders.expectedDate,
      status: purchaseOrders.status,
      amountTotalAed: purchaseOrders.amountTotalAed,
      note: purchaseOrders.note,
      lineCount: sql<number>`(select count(*) from purchase_order_lines l where l.order_id = purchase_orders.id)`,
    })
    .from(purchaseOrders)
    .where(isOpen)
    .orderBy(asc(purchaseOrders.expectedDate));
  return {
    byStatus: byStatus.map((r) => ({ status: r.status, count: n(r.count), amountAed: r2(r.amount) })),
    bySupplier: bySupplier.map((r) => ({
      supplierId: r.supplierId,
      supplierName: r.supplierName,
      country: r.country,
      leadTimeDays: r.leadTimeDays,
      paymentTermsDays: r.paymentTermsDays,
      count: n(r.count),
      amountAed: r2(r.amount),
      openCount: n(r.openCount),
      openAmountAed: r2(r.openAmount),
    })),
    open: open.map((r) => ({ ...r, amountTotalAed: r2(r.amountTotalAed), lineCount: n(r.lineCount) })),
  };
}

/** Sales orders by order month: count and value (incl. VAT). */
export async function getOrdersByMonth(user: SessionUser, f: DateRange = {}): Promise<{ month: Month; orders: number; amountTotalAed: number }[]> {
  assertAccess(user, "erp");
  const db = await getDb();
  const rows = await db
    .select({ month: salesOrders.orderMonth, orders: sql<number>`count(*)`, amount: sql<number>`coalesce(sum(${salesOrders.amountTotalAed}), 0)` })
    .from(salesOrders)
    .where(and(...rangeConds(salesOrders.orderDate, f)))
    .groupBy(salesOrders.orderMonth)
    .orderBy(asc(salesOrders.orderMonth));
  return rows.map((r) => ({ month: r.month, orders: n(r.orders), amountTotalAed: r2(r.amount) }));
}
