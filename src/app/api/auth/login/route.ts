// POST /api/auth/login  — JSON { email, password, portal: "ceo"|"sales", next? }  -> { ok, redirectTo } | { error }
// or an HTML form post with the same fields -> 303 redirect (to the portal, or back to the login page with ?error=).
// The login pages use the server actions in src/lib/auth/actions.ts; this handler is the non-JS / API path.
import { isPortal, LOGIN_PATH } from "@/lib/auth/constants";
import { performLogin } from "@/lib/auth/login";
import { clientIp } from "@/lib/auth/session";
import { sameOrigin } from "../_shared";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: "forbidden" }, { status: 403 });
  const isJson = (req.headers.get("content-type") ?? "").includes("application/json");
  let body: Record<string, unknown> = {};
  try {
    body = isJson ? await req.json() : Object.fromEntries((await req.formData()).entries());
  } catch {
    return Response.json({ error: "bad_request" }, { status: 400 });
  }
  const portal = body.portal;
  if (!isPortal(portal)) return Response.json({ error: "bad_request" }, { status: 400 });

  const res = await performLogin(portal, body, clientIp(req.headers));
  const headers: Record<string, string> = { "cache-control": "no-store" };
  if (isJson) {
    if (res.ok) return Response.json({ ok: true, redirectTo: res.redirectTo }, { headers });
    const status = res.code === "bad_request" ? 400 : res.code === "invalid" ? 401 : 429;
    if (res.retryAfterSeconds) headers["retry-after"] = String(res.retryAfterSeconds);
    return Response.json({ ok: false, error: res.error, code: res.code }, { status, headers });
  }
  const target = res.ok ? res.redirectTo : `${LOGIN_PATH[portal]}?error=${res.code}`;
  return new Response(null, { status: 303, headers: { ...headers, location: target } });
}
