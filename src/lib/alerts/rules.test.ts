import { describe, expect, it } from "vitest";
import {
  campaignCplAlerts,
  countAlerts,
  dealAlerts,
  filterAlertsForRole,
  lateOrderAlerts,
  LARGE_OVERDUE_AED,
  lowStockAlerts,
  monthElapsedShare,
  overdueReceivablesAlerts,
  sortAlerts,
  targetPaceAlerts,
  waitingStockAlerts,
  type Alert,
} from "./rules";

const ASOF = "2026-11-26";

describe("overdueReceivablesAlerts", () => {
  const inv = (contactId: string, amountDue: number, daysOverdue: number, dueDate = "2026-10-01") => ({
    invoiceNumber: `INV-${contactId}-${daysOverdue}`,
    contactId,
    contactName: `Customer ${contactId}`,
    dueDate,
    amountDue,
    daysOverdue,
  });

  it("groups by customer with aging and exact totals", () => {
    const alerts = overdueReceivablesAlerts([
      inv("A", 40_000.1, 90, "2026-08-28"),
      inv("A", 20_000.2, 10, "2026-11-16"),
      inv("B", 5_000, 5),
      inv("C", 30_000, 61),
      inv("D", 26_000, 20),
    ]);
    const a = alerts.find((x) => x.id === "receivables:A")!;
    expect(a.severity).toBe("warning"); // 40,000.10 is >60 days, below the 50k large threshold
    expect(a.amount).toBe(60_000.3);
    expect(a.date).toBe("2026-08-28");
    expect(alerts.find((x) => x.id === "receivables:B")!.severity).toBe("info");
    expect(alerts.find((x) => x.id === "receivables:C")!.severity).toBe("warning"); // long overdue but < large
    expect(alerts.find((x) => x.id === "receivables:D")!.severity).toBe("warning"); // >= warning amount
    const total = alerts.find((x) => x.id === "receivables:total")!;
    expect(total.amount).toBe(121_000.3);
  });

  it("critical only when the >60-day balance reaches the large threshold", () => {
    const below = overdueReceivablesAlerts([inv("X", LARGE_OVERDUE_AED - 0.01, 61)]);
    expect(below.find((a) => a.id === "receivables:X")!.severity).toBe("warning");
    const at = overdueReceivablesAlerts([inv("X", LARGE_OVERDUE_AED, 61)]);
    expect(at.find((a) => a.id === "receivables:X")!.severity).toBe("critical");
    // 60 days exactly is not "over 60"
    const sixty = overdueReceivablesAlerts([inv("X", 100_000, 60)]);
    expect(sixty.find((a) => a.id === "receivables:X")!.severity).toBe("warning");
  });

  it("ignores invoices not yet due and returns nothing when nothing is overdue", () => {
    expect(overdueReceivablesAlerts([inv("A", 1000, 0), inv("A", 1000, -5)])).toEqual([]);
  });
});

describe("lowStockAlerts", () => {
  const p = (sku: string, onHand: number, reorderLevel: number, incomingQty: number) => ({
    sku,
    name: `Product ${sku}`,
    onHand,
    reorderLevel,
    shortfall: Math.max(0, reorderLevel - onHand),
    unitCostAed: 100,
    incomingQty,
    nextIncomingDate: incomingQty ? "2026-12-18" : null,
  });
  it("flags below-reorder products with nothing incoming", () => {
    const out = lowStockAlerts([p("A", 9, 21, 0), p("B", 0, 40, 0), p("C", 0, 40, 400), p("D", 50, 20, 0), p("E", 22, 22, 0)]);
    const by = Object.fromEntries(out.map((a) => [a.subject, a]));
    expect(by.A.severity).toBe("warning");
    expect(by.A.amount).toBe(1200); // (21 - 9) * 100
    expect(by.B.severity).toBe("critical"); // out of stock
    expect(by.C.severity).toBe("info"); // incoming
    expect(by.D).toBeUndefined();
    expect(by.E.severity).toBe("warning"); // at the reorder level counts
  });
  it("is critical when sales orders wait for the SKU", () => {
    const [a] = lowStockAlerts([p("A", 9, 21, 0)], new Map([["A", 3]]));
    expect(a.severity).toBe("critical");
    expect(a.detail).toContain("3 sales orders");
  });
});

describe("orders", () => {
  it("waiting stock: critical when incoming does not cover demand", () => {
    const out = waitingStockAlerts([
      { sku: "A", productName: "Chair", orders: 3, quantity: 120, lineAmountAed: 99_000.555, onHand: 0, incomingQty: 400, nextIncomingDate: "2026-12-18" },
      { sku: "B", productName: "Desk", orders: 1, quantity: 10, lineAmountAed: 5000, onHand: 2, incomingQty: 0, nextIncomingDate: null },
    ]);
    expect(out[0].severity).toBe("warning");
    expect(out[0].amount).toBe(99_000.56);
    expect(out[1].severity).toBe("critical");
    expect(out[1].detail).toContain("Short by 8");
  });
  it("late orders: only past promised, critical beyond 14 days", () => {
    const o = (id: string, daysLate: number, status = "to_deliver") => ({
      id,
      customerName: "Acme",
      promisedDate: "2026-11-01",
      status,
      amountTotalAed: 1000,
      daysLate,
    });
    const out = lateOrderAlerts([o("SO-1", 0), o("SO-2", 1), o("SO-3", 14), o("SO-4", 15), o("SO-5", 30, "delivered"), o("SO-6", -3)]);
    expect(out.map((a) => [a.subject && a.id, a.severity])).toEqual([
      ["orders:late:SO-2", "warning"],
      ["orders:late:SO-3", "warning"],
      ["orders:late:SO-4", "critical"],
    ]);
  });
});

describe("dealAlerts", () => {
  const d = (id: string, createdAt: string | null, closeDate: string | null = null, isOpen = true) => ({
    id,
    dealName: `Deal ${id}`,
    amount: 10_000,
    stageLabel: "Contract sent",
    isOpen,
    closeDate,
    createdAt,
    ownerName: "Owner",
    companyName: "Co",
  });
  it("flags open deals older than 30 days relative to data_as_of, critical beyond 60", () => {
    const out = dealAlerts(
      [
        d("1", "2026-10-27T09:00:00Z"), // 30 days: not stuck
        d("2", "2026-10-26T09:00:00Z"), // 31 days
        d("3", "2026-09-26T09:00:00Z"), // 61 days
        d("4", "2026-01-01T00:00:00Z", "2026-02-01", false), // closed
        d("5", "2026-11-20T00:00:00Z", "2026-11-25"), // past close date, open
        d("6", null),
      ],
      ASOF,
    );
    const by = Object.fromEntries(out.map((a) => [a.id, a.severity]));
    expect(by).toEqual({
      "pipeline:stuck:2": "warning",
      "pipeline:stuck:3": "critical",
      "pipeline:overdue-close:5": "critical",
    });
    expect(out.find((a) => a.id === "pipeline:stuck:2")!.link).toBe("/sales/deals/2");
  });
});

describe("targetPaceAlerts", () => {
  it("pro-rates the month target by days elapsed", () => {
    expect(monthElapsedShare("2026-11-26")).toBeCloseTo(26 / 30, 10);
    expect(monthElapsedShare("2026-02-28")).toBe(1);
  });
  it("warns below 70% and is critical below 40% of the month-to-date target", () => {
    // MTD target = 300,000 * 26/30 = 260,000
    const o = (ownerId: string, currentActual: number) => ({
      ownerId,
      ownerName: ownerId,
      currentMonth: "2026-11",
      currentTarget: 300_000,
      currentActual,
    });
    const out = targetPaceAlerts([o("ok", 182_000), o("warn", 181_999), o("crit", 103_000), o("other", 0)].slice(0, 3), ASOF, "sales");
    const by = Object.fromEntries(out.map((a) => [a.subject, a]));
    expect(by.ok).toBeUndefined(); // exactly 70%
    expect(by.warn.severity).toBe("warning");
    expect(by.crit.severity).toBe("critical");
    expect(by.crit.amount).toBe(157_000);
    expect(by.crit.link).toBe("/sales/targets");
    // a different month is ignored
    expect(targetPaceAlerts([{ ...o("x", 0), currentMonth: "2026-10" }], ASOF, "ceo")).toEqual([]);
  });
});

describe("campaignCplAlerts", () => {
  const w = { from: "2026-10-28", to: ASOF };
  it("compares each campaign's CPL with the window average", () => {
    const out = campaignCplAlerts(
      [
        { campaignId: "G", name: "Google", channel: "google", spendAed: 20_000, leads: 1000 }, // 20
        { campaignId: "L", name: "LinkedIn", channel: "linkedin", spendAed: 20_000, leads: 50 }, // 400
        { campaignId: "M", name: "Meta", channel: "meta", spendAed: 10_000, leads: 100 }, // 100
        { campaignId: "Z", name: "Zero", channel: "meta", spendAed: 2_000, leads: 0 },
        { campaignId: "S", name: "Small", channel: "meta", spendAed: 500, leads: 0 },
      ],
      w,
    );
    // average = 52,500 / 1,150 = 45.65
    const by = Object.fromEntries(out.map((a) => [a.subject, a.severity]));
    expect(by).toEqual({ LinkedIn: "critical", Meta: "warning", Zero: "critical" });
  });
  it("returns nothing without leads", () => {
    expect(campaignCplAlerts([{ campaignId: "a", name: "a", channel: null, spendAed: 5000, leads: 0 }], w)).toEqual([]);
  });
});

describe("helpers", () => {
  const mk = (id: string, severity: Alert["severity"], amount: number | null, domain: Alert["domain"]): Alert => ({
    id,
    severity,
    category: domain === "crm" ? "pipeline" : "receivables",
    domain,
    title: id,
    detail: "",
    amount,
    link: null,
  });
  it("sorts by severity then amount", () => {
    const s = sortAlerts([mk("a", "info", 999, "crm"), mk("b", "critical", 1, "crm"), mk("c", "critical", 5, "crm"), mk("d", "warning", null, "crm")]);
    expect(s.map((a) => a.id)).toEqual(["c", "b", "d", "a"]);
  });
  it("role filtering drops domains a sales user may not read", () => {
    const all = [mk("fin", "critical", 1, "finance"), mk("crm", "info", 1, "crm"), mk("t", "info", 1, "targets")];
    expect(filterAlertsForRole(all, ["crm", "targets"]).map((a) => a.id)).toEqual(["crm", "t"]);
    const c = countAlerts(all);
    expect(c.total).toBe(3);
    expect(c.bySeverity).toEqual({ critical: 1, warning: 0, info: 2 });
  });
});
