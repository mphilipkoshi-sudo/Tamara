// POST /api/auth/logout[?portal=ceo|sales] — clears that door's session cookie and logs `logout`.
// Without ?portal the door is taken from the Referer path (/ceo/... or /sales/...); if unknown, both are cleared.
import { logEvent } from "@/lib/audit";
import { isPortal, LOGIN_PATH, PORTALS, type Portal } from "@/lib/auth/constants";
import { clearSession, clientIp, getCurrentUser } from "@/lib/auth/session";
import { sameOrigin } from "../_shared";

export const dynamic = "force-dynamic";

function portalFromReferer(req: Request): Portal | null {
  try {
    const p = new URL(req.headers.get("referer") ?? "").pathname;
    if (p === "/ceo" || p.startsWith("/ceo/")) return "ceo";
    if (p === "/sales" || p.startsWith("/sales/")) return "sales";
  } catch {
    /* no referer */
  }
  return null;
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: "forbidden" }, { status: 403 });
  const q = new URL(req.url).searchParams.get("portal");
  const portal = isPortal(q) ? q : portalFromReferer(req);
  const doors = portal ? [portal] : [...PORTALS];
  const ip = clientIp(req.headers);
  for (const p of doors) {
    const user = await getCurrentUser(p);
    if (user) await logEvent({ userId: user.id, type: "logout", detail: { email: user.email, portal: p }, ip });
    await clearSession(p);
  }
  const to = `${LOGIN_PATH[portal ?? "ceo"]}?signedout=1`;
  return new Response(null, { status: 303, headers: { location: to, "cache-control": "no-store" } });
}
