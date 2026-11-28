import "server-only";

import { asc, desc, eq, sql } from "drizzle-orm";
import { assertAccess, type SessionUser } from "@/lib/contracts";
import { employees } from "@/lib/db/schema";
import { type IsoDate, getDb, n, r2 } from "./_shared";

// ------------------------------- Payroll (domain "payroll") -------------------------------

export interface EmployeeRow {
  id: string;
  name: string;
  department: string | null;
  jobTitle: string | null;
  startDate: IsoDate | null;
  monthlySalaryAed: number;
  allowancesAed: number;
  monthlyTotalAed: number;
  status: string | null;
  crmOwnerId: string | null;
}

export async function listEmployees(user: SessionUser): Promise<EmployeeRow[]> {
  assertAccess(user, "payroll");
  const db = await getDb();
  const rows = await db.select().from(employees).orderBy(asc(employees.id));
  return rows.map((e) => ({
    id: e.id,
    name: `${e.firstName} ${e.lastName}`,
    department: e.department,
    jobTitle: e.jobTitle,
    startDate: e.startDate,
    monthlySalaryAed: r2(e.monthlySalaryAed),
    allowancesAed: r2(e.allowancesAed),
    monthlyTotalAed: r2(e.monthlySalaryAed + e.allowancesAed),
    status: e.status,
    crmOwnerId: e.crmOwnerId,
  }));
}

export interface PayrollSummary {
  headcount: number; // ACTIVE employees
  monthlySalaryAed: number;
  monthlyAllowancesAed: number;
  monthlyTotalAed: number;
  annualTotalAed: number; // monthly x 12
  byDepartment: { department: string; headcount: number; monthlySalaryAed: number; monthlyAllowancesAed: number; monthlyTotalAed: number }[];
}

/** Payroll from the Employees register (ACTIVE only). Not the same as P&L "Salaries" (which is the booked expense). */
export async function getPayrollSummary(user: SessionUser): Promise<PayrollSummary> {
  assertAccess(user, "payroll");
  const db = await getDb();
  const rows = await db
    .select({
      department: employees.department,
      headcount: sql<number>`count(*)`,
      salary: sql<number>`coalesce(sum(${employees.monthlySalaryAed}), 0)`,
      allowances: sql<number>`coalesce(sum(${employees.allowancesAed}), 0)`,
    })
    .from(employees)
    .where(eq(employees.status, "ACTIVE"))
    .groupBy(employees.department)
    .orderBy(desc(sql`sum(${employees.monthlySalaryAed} + ${employees.allowancesAed})`));
  const byDepartment = rows.map((r) => ({
    department: r.department ?? "Unassigned",
    headcount: n(r.headcount),
    monthlySalaryAed: r2(r.salary),
    monthlyAllowancesAed: r2(r.allowances),
    monthlyTotalAed: r2(n(r.salary) + n(r.allowances)),
  }));
  const s = byDepartment.reduce((a, d) => a + d.monthlySalaryAed, 0);
  const al = byDepartment.reduce((a, d) => a + d.monthlyAllowancesAed, 0);
  return {
    headcount: byDepartment.reduce((a, d) => a + d.headcount, 0),
    monthlySalaryAed: r2(s),
    monthlyAllowancesAed: r2(al),
    monthlyTotalAed: r2(s + al),
    annualTotalAed: r2((s + al) * 12),
    byDepartment,
  };
}
