# Auth: sessions, doors, lockout, audit

Owner: Auth lane. Code: `src/lib/auth/**`, `src/lib/audit/**`, `src/middleware.ts`, `src/app/{ceo,sales}/login/**`,
`src/app/api/auth/**`, `scripts/seed-users.ts`.

## Two doors, two cookies

| Door | Sign-in page | Cookie | Role allowed to sign in |
|---|---|---|---|
| Executive | `/ceo/login` | `tamra_ceo` | `ceo` only |
| Sales | `/sales/login` | `tamra_sales` | `sales` only |

- A sales account at the CEO door, or the CEO at the sales door, gets the same neutral
  "Incorrect email or password." as a wrong password, and a `login_failed` event with `reason: "wrong_door"`.
- The JWT is bound to its door (`aud = tamra:ceo|tamra:sales`), so a token copied into the other cookie is rejected.
- The CEO may **preview** the sales area: `/sales/**` accepts the sales cookie first, then the CEO cookie.
  `/ceo/**` accepts only the CEO cookie.

## Session

- JWT, HS256 (`jose`), claims `sub` (users.id), `role`, `portal`, `sv`, `iss=tamra-dashboard`, `aud`, `iat`, `exp`.
- Lifetime 8 h. Cookie: `httpOnly`, `sameSite=lax`, `secure` in production, `path=/`.
- `sv` (session version) is a SHA-256 fingerprint of the user's password hash: **resetting a password signs the
  user out everywhere**.
- On every request the server re-reads the user (cheap primary-key lookup, cached per request with React `cache`):
  must exist, be `active`, have the same role as the token, and the same `sv`. Deactivating a user or changing
  their role takes effect on their next request.
- Key: `SESSION_SECRET` (32+ chars, required in production; a shorter value is an error). In development
  only, if unset, a random secret is generated once into `.local/session-secret` (gitignored).

## Middleware (`src/middleware.ts`)

Matches `/ceo`, `/ceo/**`, `/sales`, `/sales/**`; the two login pages are public. Checks the right cookie is
present and its JWT verifies, else redirects to the door's login with `?next=` (and `?expired=1` when a stale
cookie was present, which it deletes). Sets `x-tamra-path` for the server guards and `Cache-Control: private,
no-store` on guarded pages.

Dev without `SESSION_SECRET`: the edge runtime cannot read `.local/session-secret`, so the middleware only checks
the token's issuer/audience/expiry and the server guard does the full signature check. With `SESSION_SECRET` set
(always in production) the middleware verifies the signature. Missing secret in production: fail closed.

**The middleware is a convenience, not the security boundary.** Layouts call `requireUser`, data functions call
`assertAccess`.

## API for other lanes (`@/lib/auth`)

```ts
import { requireUser, requireApiUser, getCurrentUser } from "@/lib/auth";

// Layout / page (server component). Redirects to the right login on failure.
const user = await requireUser(["ceo"]);              // src/app/ceo/(app)/layout.tsx  -> reads tamra_ceo only
const user = await requireUser(["sales", "ceo"]);     // src/app/sales/(app)/layout.tsx -> tamra_sales, then tamra_ceo

// Route handler. Returns the user or a ready 401/403 JSON Response.
const user = await requireApiUser(["ceo"]);
if (user instanceof Response) return user;

// Optional: pin a door explicitly.
await requireUser(["sales", "ceo"], { portal: "sales" });

const maybe = await getCurrentUser();       // CEO session first, then sales; null if none
const maybe = await getCurrentUser("sales");
```

All return `AuthenticatedUser` = `SessionUser` (from `contracts.ts`) plus `portal: "ceo" | "sales"`.
A 403 from `requireApiUser` also logs `access_denied`.

**Logout:** `POST /api/auth/logout?portal=ceo|sales`. Without `?portal` the door is taken from the Referer
path; if unknown both cookies are cleared. Recommended for the shells:
`<AppShell logoutAction="/api/auth/logout?portal=ceo" …>` and `…?portal=sales` (the CEO previewing sales
should keep `?portal=sales`, which then just clears the absent sales cookie; or use `?portal=ceo` for a
"Sign out" that ends the CEO session).

**Login:** the pages use server actions (`loginCeoAction`, `loginSalesAction` in `src/lib/auth/actions.ts`,
`useActionState` for pending/error state). `POST /api/auth/login` also accepts JSON or a form post
`{ email, password, portal, next? }` (same-origin only). `next` is only honoured inside the same portal
(`safeNext`), so there are no open redirects.

### User management (`@/lib/auth`, CEO only; for the Extras lane's `/ceo/users`)

| Function | Notes |
|---|---|
| `listUsers(actor)` | `ManagedUser[]` (no password hashes) |
| `createUser(actor, { email, name, role, ownerId?, password? })` | omitted password -> random one returned **once** as `temporaryPassword`; `ownerId` checked against the synced `owners` table |
| `updateUser(actor, id, { name?, email?, role?, ownerId? })` | role -> `ceo` clears `ownerId`; cannot demote the last active CEO |
| `setActive(actor, id, active)` | cannot deactivate the last active CEO |
| `resetPassword(actor, id, newPassword?)` | signs the user out everywhere; random password returned once if none given |

Errors are `UserAdminError` with `code: "forbidden" | "not_found" | "conflict" | "invalid" | "last_ceo"` and a
user-facing `message`. Each change logs `user_created` / `user_updated` (no passwords in the detail).
Password policy (`passwordPolicyError`): 12+ chars, letters and digits, max 72 bytes (bcrypt limit).

## Passwords and lockout

- bcrypt (`bcryptjs`), cost 12. Unknown emails still run one bcrypt compare against a dummy hash (no timing oracle).
- **Lockout:** 5 counted failures for one email within 15 minutes lock that email until the 5th-most-recent failure
  is 15 minutes old. Stored in `audit_events` (works across serverless instances). A successful sign-in resets the
  count. Attempts during a lock are logged with `reason: "locked"` and do not extend it. Unknown emails lock too.
  The locked message is shown to the user (it does not reveal whether the account exists).
- **IP throttle:** 30 attempts per IP per 15 min, in memory per instance (best effort only).

## Audit (`@/lib/audit`)

```ts
logEvent({ userId, type, detail?, ip? })      // never throws; drops keys that look like password/secret/token/api key
listEvents(user, { limit?, type?, userId?, beforeId? })   // CEO only (throws AuditAccessError and logs access_denied)
```

Returns `AuditEvent { id, at, type, userId, userEmail, userName, detail, ip }`, newest first, limit 1..1000.
Auth logs: `login` (detail `email, portal`), `login_failed` (`email, portal, reason: unknown_email | bad_password |
inactive | wrong_door | locked | ip_throttled`), `logout`, `access_denied`, `user_created`, `user_updated`.

## Seeding users

```bash
npm run seed:users                 # CEO from SEED_CEO_EMAIL + SEED_CEO_PASSWORD (policy-checked)
npm run seed:users -- --dev        # + demo accounts, random passwords -> .local/credentials.md (gitignored)
```
`package.json`: `"seed:users": "tsx --conditions=react-server scripts/seed-users.ts"`.

Demo accounts: `ceo@tamratrading.example` (CEO), `head.sales@tamratrading.example` (sales, `ownerId: null` =
sees all owners) and the six account managers with their real CRM emails and owner ids (`OWN-101..106`, read
from the synced `owners` table, or `/crm/v3/owners` if the sync has not run). Re-running `--dev` issues new
passwords. Passwords are never printed.

## Tests

`npx vitest run src/lib/auth` — hashing, JWT round-trip / tamper / alg=none / wrong key / door binding / expiry,
`safeNext`, lock maths, cross-door refusal, neutral errors, lockout and unlock against a temp libSQL DB, audit
redaction and CEO-only listing, user management.

## CEO account recovery

If the CEO can no longer sign in (forgotten password, locked out, deactivated):

1. In the hosting environment (Vercel → Settings → Environment Variables, Production) set
   `RECOVER_CEO_EMAIL` and `RECOVER_CEO_PASSWORD` (12+ characters, letters and numbers), then redeploy.
2. Sign in at `/ceo/login` with exactly those credentials.
   - If a CEO has that email, its password is reset and the account reactivated (a lockout is lifted).
   - If no user has that email, a new CEO is created; deactivate the old account in Users.
   - A sales account with that email is never changed.
3. Delete both variables. `/api/health` shows `recovery.active: true` until you do.

Each recovery password works once (an HMAC fingerprint is kept in the audit log), and every use is audited.
