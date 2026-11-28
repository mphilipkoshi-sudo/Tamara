import "server-only";

export * from "./catalog";
export * from "./csv";
export { loadDataset, parseExportParams, type ExportParams, type ExportResult } from "./datasets";
export { buildExecutiveSummaryHtml, escapeHtml } from "./summary";

/** Refuse cross-site requests (a download triggered from another site). Browsers that send no
 *  Sec-Fetch-Site (old ones, curl) are allowed; the session cookie is still required. */
export function isCrossSite(req: Request): boolean {
  return req.headers.get("sec-fetch-site") === "cross-site";
}
