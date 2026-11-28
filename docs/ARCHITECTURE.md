# Tamra Executive Dashboard: architecture

Chief Architect's contract for every lane. Read this first, and `src/lib/contracts.ts`.

## What we are building

A user-restricted dashboard over Tamra Trading LLC's six systems (CRM, ERP, Finance, Marketing, Sheets, Teams).
API docs: `GET https://tamra-company-apis-saqr-academy.vercel.app/docs` (no key needed).

- **CEO portal** at `/ceo` (admin): sees everything, manages users, reads the audit log, chats with the data.
- **Sales portal** at `/sales`: CRM only, plus the sales-vs-targets sheet. Nothing from ERP, Finance, Marketing or Teams.
- Two **separate sign-in entrances**: `/ceo/login` and `/sales/login`. A sales user cannot sign in at the CEO door and vice versa. `/` is a branded landing page with the two doors.
- Approved extras: **Alerts panel**, **Sales vs targets**, **Audit log**, **Export** (CSV per table + PDF summary).

## Stack (fixed)

Next.js 15 App Router, React 19, TypeScript strict, Tailwind v4, Recharts, lucide-react, Drizzle ORM on libSQL
(`DATABASE_URL`, default `file:./data/tamra.db`; Turso in production), `jose` for signed session cookies,
`bcryptjs` for passwords, `zod` for input validation, `@anthropic-ai/sdk` for chat, `vitest` for tests, `tsx` for scripts.
All installed. **Do not run `npm install`.** If you truly need a package, say so in your final report.

## Non-negotiable rules

1. **The repo is public.** No keys, passwords, tokens or real secrets in any committed file. Secrets come from env vars (`.env.example` lists them). Generated credentials go in `.local/` (gitignored).
2. **The Tamra API is called only from the server** (sync job). Pages read our own database, never the API directly. In this dev container the network proxy injects the Tamra key, so send `Authorization: Bearer ${process.env.TAMRA_API_KEY || "proxy-injected"}`.
3. **Access is enforced on the server, twice:** the route/page guard (`requireUser`) AND every data function calls `assertAccess(user, domain)` from `src/lib/contracts.ts`. Data functions take `user: SessionUser` as their first argument. Client components never receive data the role may not see.
4. Every module touching the DB, secrets or the API starts with `import "server-only";`.
5. Money is AED. "Today" for the data is the sync's `data_as_of` (from `/health`, currently 2026-11-26), never the wall clock.
6. Numbers must be exact: totals are computed from stored records, not estimated.

## Lanes and folder ownership

Edit only files you own. Shared files (`package.json`, `src/lib/contracts.ts`, this doc) belong to the Chief Architect.

| Lane | Owns |
|---|---|
| Design | `src/app/globals.css`, `src/app/layout.tsx`, `src/app/page.tsx` (landing), `src/components/ui/**`, `src/components/charts/**`, `src/components/shell/**`, `src/app/design/**` (component gallery), `docs/DESIGN.md` |
| Data | `src/lib/tamra/**` (API client), `src/lib/db/**` (schema + client; **includes** the `users`, `audit_events` tables so there is one schema), `src/lib/sync/**`, `src/lib/data/**` (query functions), `scripts/sync.ts`, `src/app/api/cron/**`, `drizzle.config.ts`, `vercel.json`, `docs/DATA.md` |
| Auth | `src/lib/auth/**`, `src/lib/audit/**`, `src/middleware.ts`, `src/app/ceo/login/**`, `src/app/sales/login/**`, `src/app/api/auth/**`, `scripts/seed-users.ts`, `docs/AUTH.md` |
| CEO dashboard | `src/app/ceo/(app)/**` except `chat/`, `alerts/`, `audit/`, `users/`; `src/components/ceo/**` |
| Sales dashboard | `src/app/sales/(app)/**`, `src/components/sales/**` |
| Chat | `src/lib/chat/**`, `src/app/api/chat/**`, `src/components/chat/**`, `src/app/ceo/(app)/chat/**` |
| Extras | `src/lib/alerts/**`, `src/lib/export/**`, `src/app/api/export/**`, `src/app/ceo/(app)/alerts/**`, `src/app/ceo/(app)/audit/**`, `src/app/ceo/(app)/users/**`, `src/components/extras/**` |

## Routing

```
/                      landing, two doors
/ceo/login             CEO sign-in (Auth)
/ceo/(app)/...         CEO app; layout calls requireUser(["ceo"]) and renders the shell
/sales/login           Sales sign-in (Auth)
/sales/(app)/...       Sales app; layout calls requireUser(["sales","ceo"]) (CEO may preview)
/api/auth/*            login / logout (Auth)
/api/cron/sync         Vercel Cron, Bearer CRON_SECRET (Data)
/api/chat              CEO only (Chat)
/api/export/*          role-checked per dataset (Extras)
```

## Cross-lane interfaces

- **Auth** (`src/lib/auth`): `getCurrentUser(): Promise<SessionUser | null>`, `requireUser(roles: Role[]): Promise<SessionUser>` (redirects to the right login page), `requireApiUser(roles: Role[]): Promise<SessionUser | Response>` for route handlers (401/403 JSON).
- **Audit** (`src/lib/audit`): `logEvent({ userId, type: AuditEventType, detail?: Record<string, unknown>, ip? })`, `listEvents(user, { limit, type? })` (CEO only).
- **Data** (`src/lib/data`): documented in `docs/DATA.md` with every function's signature and return type. Phase-2 lanes use only these; if one is missing, add a small query in your own folder that still calls `assertAccess`, and mention it in your report.
- **Design** (`src/components`): documented in `docs/DESIGN.md`. Phase-2 lanes build pages only from these components and tokens.

## Working in parallel

Several lanes edit this tree at the same time. Do not run `next build`, `next dev` or anything writing `.next/` unless your lane says so.
Type-check with `npx tsc --noEmit -p .` and only fix errors in files you own (others may be mid-edit).
Do not commit; the Chief Architect commits.
