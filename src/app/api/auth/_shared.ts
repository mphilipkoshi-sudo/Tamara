import "server-only";

/** Same-origin check for state-changing auth POSTs (login CSRF). Missing Origin (old clients) falls back to Referer. */
export function sameOrigin(req: Request): boolean {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!host) return false;
  const src = req.headers.get("origin") ?? req.headers.get("referer");
  if (!src) return false;
  try {
    return new URL(src).host === host;
  } catch {
    return false;
  }
}
