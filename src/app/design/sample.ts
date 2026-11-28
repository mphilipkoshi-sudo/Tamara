// SAMPLE DATA for the component gallery only. Not real Tamra figures.
import type { NavItem } from "@/components/shell/AppShell";

export const SAMPLE_AS_OF = "2026-11-26";

export const monthly = [
  { month: "2025-12", revenue: 1180000, expenses: 910000, target: 1200000 },
  { month: "2026-01", revenue: 1040000, expenses: 880000, target: 1100000 },
  { month: "2026-02", revenue: 1120000, expenses: 905000, target: 1100000 },
  { month: "2026-03", revenue: 1310000, expenses: 960000, target: 1250000 },
  { month: "2026-04", revenue: 1270000, expenses: 990000, target: 1250000 },
  { month: "2026-05", revenue: 1405000, expenses: 1010000, target: 1300000 },
  { month: "2026-06", revenue: 1360000, expenses: 1030000, target: 1300000 },
  { month: "2026-07", revenue: 1220000, expenses: 1000000, target: 1300000 },
  { month: "2026-08", revenue: 1190000, expenses: 985000, target: 1250000 },
  { month: "2026-09", revenue: 1480000, expenses: 1060000, target: 1400000 },
  { month: "2026-10", revenue: 1555000, expenses: 1095000, target: 1450000 },
  { month: "2026-11", revenue: 1612000, expenses: 1120000, target: 1500000 },
];

export const channels = [
  { month: "2026-06", direct: 620000, partners: 410000, tenders: 330000 },
  { month: "2026-07", direct: 560000, partners: 380000, tenders: 280000 },
  { month: "2026-08", direct: 540000, partners: 390000, tenders: 260000 },
  { month: "2026-09", direct: 690000, partners: 450000, tenders: 340000 },
  { month: "2026-10", direct: 720000, partners: 470000, tenders: 365000 },
  { month: "2026-11", direct: 760000, partners: 480000, tenders: 372000 },
];

export const owners = [
  { owner: "Layla Haddad", won: 1840000 },
  { owner: "Omar Siddiqui", won: 1525000 },
  { owner: "Priya Nair", won: 1310000 },
  { owner: "Daniel Okafor", won: 980000 },
  { owner: "Sara Al Mansoori", won: 760000 },
];

export const categories = [
  { name: "Workstations", value: 4120000, slot: 1 },
  { name: "Seating", value: 2980000, slot: 2 },
  { name: "Storage", value: 1460000, slot: 3 },
  { name: "Meeting tables", value: 1120000, slot: 4 },
  { name: "Acoustic pods", value: 640000, slot: 5 },
  { name: "Accessories", value: 310000, slot: 6 },
  { name: "Lighting", value: 120000, slot: 7 },
];

export const stages = [
  { name: "Lead", count: 184, amount: 21400000 },
  { name: "Qualified", count: 121, amount: 15800000 },
  { name: "Proposal", count: 68, amount: 9700000 },
  { name: "Negotiation", count: 37, amount: 5600000 },
  { name: "Won", count: 22, amount: 3450000 },
];

export const deals = [
  { id: "D-1042", account: "Emaar Business Park", owner: "Layla Haddad", stage: "Negotiation", amount: 640000, close: "2026-12-12", prob: 0.7 },
  { id: "D-1038", account: "DIFC Gate Village 5", owner: "Omar Siddiqui", stage: "Proposal", amount: 418500, close: "2026-12-20", prob: 0.45 },
  { id: "D-1031", account: "Jumeirah Lakes Office", owner: "Priya Nair", stage: "Qualified", amount: 1250000, close: "2027-01-15", prob: 0.25 },
  { id: "D-1027", account: "Al Quoz Creative Hub", owner: "Daniel Okafor", stage: "Won", amount: 212300, close: "2026-11-18", prob: 1 },
  { id: "D-1019", account: "Business Bay Tower B", owner: "Sara Al Mansoori", stage: "Lead", amount: 96000, close: "2027-02-01", prob: 0.1 },
  { id: "D-1012", account: "Dubai Silicon Oasis HQ", owner: "Layla Haddad", stage: "Proposal", amount: 538000, close: null, prob: 0.4 },
];

export const sampleNav: NavItem[] = [
  { href: "/design/shell", label: "Overview", icon: "overview", exact: true },
  { href: "/design/shell/finance", label: "Finance", icon: "finance", section: "Company" },
  { href: "/design/shell/erp", label: "Operations", icon: "erp", section: "Company" },
  { href: "/design/shell/crm", label: "Sales & CRM", icon: "crm", section: "Company" },
  { href: "/design/shell/marketing", label: "Marketing", icon: "marketing", section: "Company" },
  { href: "/design/shell/teams", label: "People", icon: "teams", section: "Company" },
  { href: "/design/shell/chat", label: "Ask Tamra", icon: "chat", section: "Tools" },
  { href: "/design/shell/alerts", label: "Alerts", icon: "alerts", section: "Tools", badge: 3 },
  { href: "/design/shell/audit", label: "Audit log", icon: "audit", section: "Admin" },
  { href: "/design/shell/users", label: "Users", icon: "users", section: "Admin" },
];

export const sampleSalesNav: NavItem[] = [
  { href: "/design/shell", label: "My pipeline", icon: "pipeline", exact: true },
  { href: "/design/shell/deals", label: "Deals", icon: "crm" },
  { href: "/design/shell/accounts", label: "Accounts", icon: "accounts" },
  { href: "/design/shell/targets", label: "Targets", icon: "targets" },
];
