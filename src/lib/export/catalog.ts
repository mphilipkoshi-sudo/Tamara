// Export catalog: which datasets exist and which domain each one needs. Pure (no data access), so client
// components (ExportButton) and the route handler share one list.
import type { Domain, Role } from "../contracts";
import { canAccess } from "../contracts";

export const EXPORT_DATASETS = [
  "deals",
  "companies",
  "contacts",
  "targets",
  "invoices",
  "overdue",
  "orders",
  "stock",
  "campaigns",
  "alerts",
] as const;

export type ExportDataset = (typeof EXPORT_DATASETS)[number];

export interface DatasetInfo {
  label: string;
  description: string;
  /** Domain required to export. "alerts" is role-filtered row by row, so it needs only a sign-in. */
  domain: Domain | null;
  /** Which query params the dataset honours. */
  params: readonly ("from" | "to" | "owner")[];
}

export const DATASET_INFO: Record<ExportDataset, DatasetInfo> = {
  deals: { label: "Deals", description: "Every CRM deal; from/to filter the close date.", domain: "crm", params: ["from", "to", "owner"] },
  companies: { label: "Companies", description: "CRM companies with deal counts and won amounts.", domain: "crm", params: ["owner"] },
  contacts: { label: "Contacts", description: "CRM contacts; from/to filter the created date.", domain: "crm", params: ["from", "to", "owner"] },
  targets: { label: "Sales vs targets", description: "Monthly target vs closed-won per account manager.", domain: "targets", params: ["owner"] },
  invoices: { label: "Invoices", description: "All sales invoices; from/to filter the invoice date.", domain: "finance", params: ["from", "to"] },
  overdue: { label: "Overdue invoices", description: "Unpaid invoices past their due date, with aging.", domain: "finance", params: [] },
  orders: { label: "Sales orders", description: "ERP sales orders; from/to filter the order date.", domain: "erp", params: ["from", "to"] },
  stock: { label: "Stock", description: "Active products: on hand, reorder level, incoming.", domain: "erp", params: [] },
  campaigns: { label: "Campaigns", description: "Campaign performance; from/to filter the insight date.", domain: "marketing", params: ["from", "to"] },
  alerts: { label: "Alerts", description: "Current alerts visible to you.", domain: null, params: [] },
};

export function isExportDataset(v: string): v is ExportDataset {
  return (EXPORT_DATASETS as readonly string[]).includes(v);
}

export function canExport(role: Role, dataset: ExportDataset): boolean {
  const d = DATASET_INFO[dataset].domain;
  return d === null || canAccess(role, d);
}

/** Datasets a role may export, in catalog order. */
export function exportableDatasets(role: Role): ExportDataset[] {
  return EXPORT_DATASETS.filter((d) => canExport(role, d));
}
