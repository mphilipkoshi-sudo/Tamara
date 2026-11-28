import "server-only";

// Server-only query layer. Every function takes the SessionUser first and calls assertAccess.
// See docs/DATA.md for signatures and metric definitions.
export * from "./meta";
export * from "./crm";
export * from "./targets";
export * from "./erp";
export * from "./finance";
export * from "./payroll";
export * from "./marketing";
export * from "./teams";
export {
  type Page,
  type DateRange,
  type IsoDate,
  type Month,
  type DealStage,
  DEAL_STAGES,
  RESTRICT_ACCOUNT_MANAGERS_TO_OWN_RECORDS,
} from "./_shared";
