import { AccessDeniedError } from "@/lib/contracts";
import { clientIp, requireApiUser } from "@/lib/auth";
import { logEvent } from "@/lib/audit";
import { getDataAsOf } from "@/lib/data";
import {
  canExport,
  csvFileName,
  isCrossSite,
  isExportDataset,
  loadDataset,
  parseExportParams,
  toCsv,
} from "@/lib/export";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function json(status: number, error: string) {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

/** GET /api/export/{dataset}?from&to&owner -> CSV download. Role-checked per dataset. */
export async function GET(req: Request, { params }: { params: Promise<{ dataset: string }> }) {
  const user = await requireApiUser(["ceo", "sales"]);
  if (user instanceof Response) return user;
  if (isCrossSite(req)) return json(403, "forbidden");

  const { dataset } = await params;
  if (!isExportDataset(dataset)) return json(404, "unknown dataset");
  const ip = clientIp(req.headers);
  if (!canExport(user.role, dataset)) {
    await logEvent({ userId: user.id, type: "access_denied", detail: { resource: "export", dataset }, ip });
    return json(403, "forbidden");
  }

  const query = parseExportParams(dataset, new URL(req.url).searchParams);
  try {
    const [asOf, { columns, rows }] = await Promise.all([getDataAsOf(), loadDataset(user, dataset, query)]);
    const body = toCsv(columns, rows);
    await logEvent({
      userId: user.id,
      type: "export",
      detail: { dataset, format: "csv", rows: rows.length, portal: user.portal, ...query },
      ip,
    });
    return new Response(body, {
      status: 200,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="${csvFileName(dataset, asOf)}"`,
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (err) {
    if (err instanceof AccessDeniedError) {
      await logEvent({ userId: user.id, type: "access_denied", detail: { resource: "export", dataset }, ip });
      return json(403, "forbidden");
    }
    console.error("[export] failed", dataset, err);
    return json(500, "export failed");
  }
}
