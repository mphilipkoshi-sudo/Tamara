import { Kanban, Megaphone, Package, Receipt, Target, Truck } from "lucide-react";
import type { AlertCategory, AlertSeverity } from "@/lib/alerts/rules";
import type { Status } from "@/components/ui";

export const SEVERITY_LABEL: Record<AlertSeverity, string> = { critical: "Critical", warning: "Warning", info: "Info" };
export const SEVERITY_STATUS: Record<AlertSeverity, Status> = { critical: "critical", warning: "warning", info: "info" };

export const CATEGORY_ICON: Record<AlertCategory, typeof Receipt> = {
  receivables: Receipt,
  inventory: Package,
  orders: Truck,
  pipeline: Kanban,
  targets: Target,
  marketing: Megaphone,
};

/** Left rail colour per severity (status mark tokens). */
export const SEVERITY_RAIL: Record<AlertSeverity, string> = {
  critical: "bg-[var(--status-critical)]",
  warning: "bg-[var(--status-warning)]",
  info: "bg-[var(--info)]",
};
