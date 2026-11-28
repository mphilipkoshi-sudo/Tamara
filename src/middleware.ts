// Fast gate for /ceo/** and /sales/** (sign-in pages excluded): a session cookie for the right door must be
// present and its JWT must verify. Real checks (user still active, role, password not reset) happen on the
// server in requireUser / requireApiUser and in every data function via assertAccess.
import { decodeJwt } from "jose/jwt/decode";
import { NextResponse, type NextRequest } from "next/server";
import { JWT_ISSUER, jwtAudience, LOGIN_PATH, SESSION_COOKIE, type Portal } from "./lib/auth/constants";
import { secretKeyFromEnv, verifySession } from "./lib/auth/token";

export const config = {
  matcher: ["/ceo", "/ceo/:path*", "/sales", "/sales/:path*"],
};

/** Signature check when SESSION_SECRET is available. In local dev without it (the server derives a key into
 * .local/, which the edge runtime cannot read) fall back to a claims/expiry check; the server still verifies. */
async function valid(token: string | undefined, portal: Portal): Promise<boolean> {
  if (!token) return false;
  let key: Uint8Array | null = null;
  try {
    key = secretKeyFromEnv();
  } catch {
    return false; // misconfigured secret: fail closed
  }
  if (key) return (await verifySession(token, key, portal)) !== null;
  if (process.env.NODE_ENV === "production") return false;
  try {
    const c = decodeJwt(token);
    const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
    return c.iss === JWT_ISSUER && aud.includes(jwtAudience(portal)) && typeof c.exp === "number" && c.exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const portal: Portal = pathname === "/ceo" || pathname.startsWith("/ceo/") ? "ceo" : "sales";
  const login = LOGIN_PATH[portal];

  // Sign-in pages stay public.
  if (pathname === login || pathname.startsWith(login + "/")) return NextResponse.next();

  // The sales area also admits the CEO (preview); the CEO area admits only the CEO door's session.
  const accepted: Portal[] = portal === "ceo" ? ["ceo"] : ["sales", "ceo"];
  let ok = false;
  let stale = false;
  for (const p of accepted) {
    const token = req.cookies.get(SESSION_COOKIE[p])?.value;
    if (await valid(token, p)) {
      ok = true;
      break;
    }
    if (token && p === portal) stale = true;
  }

  if (!ok) {
    const url = req.nextUrl.clone();
    url.pathname = login;
    url.search = "";
    url.searchParams.set("next", pathname + search);
    if (stale) url.searchParams.set("expired", "1");
    const res = NextResponse.redirect(url);
    if (stale) res.cookies.delete(SESSION_COOKIE[portal]);
    return res;
  }

  // Pass the path on so server guards can send people back here after sign-in.
  const h = new Headers(req.headers);
  h.set("x-tamra-path", pathname + search);
  const res = NextResponse.next({ request: { headers: h } });
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
