import { clientIp, requireApiUser } from "@/lib/auth";
import { logEvent } from "@/lib/audit";
import { buildExecutiveSummaryHtml, isCrossSite } from "@/lib/export";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/export/summary -> one-page, print-styled executive summary (HTML). It opens the print dialog
 * so the CEO can "Save as PDF"; add ?print=0 to just view it. CEO only.
 */
export async function GET(req: Request) {
  const user = await requireApiUser(["ceo"]);
  if (user instanceof Response) return user;
  if (isCrossSite(req)) {
    return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers: { "content-type": "application/json" } });
  }
  const autoPrint = new URL(req.url).searchParams.get("print") !== "0";
  try {
    const html = await buildExecutiveSummaryHtml(user, { autoPrint });
    await logEvent({
      userId: user.id,
      type: "export",
      detail: { dataset: "summary", format: "pdf-print" },
      ip: clientIp(req.headers),
    });
    return new Response(html, {
      status: 200,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
        "x-frame-options": "DENY",
        "referrer-policy": "no-referrer",
      },
    });
  } catch (err) {
    console.error("[export] summary failed", err);
    return new Response(JSON.stringify({ error: "export failed" }), { status: 500, headers: { "content-type": "application/json" } });
  }
}
