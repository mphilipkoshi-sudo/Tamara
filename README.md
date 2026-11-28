# Tamra Executive Dashboard

A private, role-restricted dashboard over Tamra Trading LLC's six business systems (CRM, ERP, Finance, Marketing,
the sales-targets sheet and Teams). It has two separate sign-in doors:

| Door | Who | Sees |
|---|---|---|
| **Executive** `/ceo/login` → `/ceo` | The CEO (admin) | Everything: overview, sales, finance (P&L, receivables, cash, payroll), operations, marketing, Teams messages, alerts, **Ask Tamra** (chat with the data), audit log and user management. The CEO can also preview the Sales portal. |
| **Sales** `/sales/login` → `/sales` | Head of Sales and account managers | CRM only (pipeline, deals, customers, contacts) plus sales vs targets. No finance, ERP, marketing, payroll or Teams data. |

A sales account cannot sign in at the Executive door, and the CEO cannot sign in at the Sales door. Both are refused with
the same neutral message. Access is checked twice on the server: by the page or route guard, and again inside every data
function (`assertAccess`). Client components never receive data the role may not see.

`/` is a branded landing page with the two doors.

## How it works

- **Sync:** a server job pulls every system from the Tamra API into our own database (libSQL/SQLite locally, Turso in
  production). Pages only read the database and never call the API. "Today" in the data is the sync's `data_as_of`,
  not the wall clock.
- **Exact numbers:** every total is computed from the stored records. Ask Tamra answers with read-only SQL and summary
  tools over the same database, and shows how it got each answer ("How I got this").
- **Extras:** alerts (overdue receivables, stock shortfalls, late orders, stuck deals, account managers behind target,
  expensive campaigns), CSV export per table plus a printable one-page executive summary, an audit log of sign-ins,
  exports, chat questions and user changes, and user management.

Stack: Next.js 15 (App Router), React 19, TypeScript, Tailwind v4, Recharts, Drizzle ORM on libSQL, `jose` sessions,
`bcryptjs`, `zod`, `@anthropic-ai/sdk`, Vitest. Deeper docs: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md),
[`docs/DATA.md`](docs/DATA.md), [`docs/AUTH.md`](docs/AUTH.md), [`docs/DESIGN.md`](docs/DESIGN.md).

## Local setup

Needs Node 22+.

```bash
npm install
cp .env.example .env.local     # then fill it in (see below). .env* files are gitignored: never commit secrets.
npm run sync                   # pull all systems into data/tamra.db (about 280 API requests, about 70 s)
npm run seed:users -- --dev    # CEO + Head of Sales + one account per CRM owner
npm run dev                    # http://localhost:3000
```

`seed:users -- --dev` writes the generated passwords to `.local/credentials.md` (gitignored). Running it again issues
new passwords. Without `--dev`, only the CEO account from `SEED_CEO_EMAIL` / `SEED_CEO_PASSWORD` is created.

### Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `TAMRA_API_BASE` | yes | Tamra API base URL |
| `TAMRA_API_KEY` | yes (for sync) | API key, server side only |
| `DATABASE_URL` | yes | `file:./data/tamra.db` locally; a Turso `libsql://…` URL on Vercel |
| `DATABASE_AUTH_TOKEN` | Turso only | Turso database token |
| `SESSION_SECRET` | production | 32+ random characters; signs session cookies. In dev a key is generated into `.local/` if unset, but set it to get full checks in the middleware too. |
| `CRON_SECRET` | production | Bearer token Vercel Cron sends to `/api/cron/sync` |
| `ANTHROPIC_API_KEY` | for chat | Enables Ask Tamra. Without it the chat shows a "not switched on yet" notice. |
| `CHAT_MODEL` | no | Default `claude-opus-5-5` |
| `CHAT_EFFORT` | no | `low` / `medium` / `high` (default) / `xhigh` / `max` |
| `SEED_CEO_EMAIL`, `SEED_CEO_PASSWORD` | for seeding | First CEO account |

Behind an HTTPS proxy (some dev containers), Node's `fetch` only uses the proxy when `NODE_USE_ENV_PROXY=1` is set at
start-up. `npm run sync` sets it for itself. Set it by hand if you call `/api/cron/sync` from `npm run dev`.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run sync` | Full sync. `-- --verify` also cross-checks totals against the live API. |
| `npm run seed:users` | Create the CEO (`-- --dev` adds the demo accounts) |
| `npm test` | Unit and integration tests (Vitest). Tests that need the live API are skipped. |
| `npm run test:live` | Live cross-checks of the database against the API |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |

## Deploying to Vercel

1. **Database:** create a Turso database. Set `DATABASE_URL` (the `libsql://…` URL) and `DATABASE_AUTH_TOKEN`. The
   Vercel filesystem is read-only, so a local file database will not work there. Tables are created automatically on
   first use.
2. **Environment variables:** set everything in the table above in the Vercel project (Production). `SESSION_SECRET`
   is required: production refuses to start sessions without it.
3. **First data load:** run `npm run sync` once from your machine with the production `DATABASE_URL` /
   `DATABASE_AUTH_TOKEN` in `.env.local`, then `npm run seed:users` (with `SEED_CEO_EMAIL` / `SEED_CEO_PASSWORD`).
   Create sales accounts from **Users** in the Executive portal, or with `-- --dev`.
4. **Daily sync:** `vercel.json` schedules `/api/cron/sync` at 02:17 UTC. Vercel sends `CRON_SECRET` as a Bearer
   token. A sync takes about 70–150 s; the route allows 300 s (`maxDuration`), which needs a plan that permits it.
5. `next.config.ts` keeps `@libsql/client` / `libsql` out of the bundle (native binaries).

## Roles in detail

- **CEO:** every page under `/ceo`. Manages users (create, edit, deactivate, reset password; the last active CEO
  cannot be removed). Reads the audit log. Exports any dataset and the executive summary. Chats with the data.
- **Head of Sales** (sales role, no CRM owner): the whole sales team's CRM and targets.
- **Account manager** (sales role, linked to a CRM owner): the Sales portal with "My" views for their own pipeline,
  targets and rank. By default they can still browse the whole CRM. Set `RESTRICT_ACCOUNT_MANAGERS_TO_OWN_RECORDS` in
  `src/lib/data/_shared.ts` to pin them to their own records.

Security notes: sessions are per-door httpOnly cookies (8 h), invalidated when the password changes. Sign-in has a
per-email lockout (5 failures in 15 minutes) stored in the database. Exports and chat are logged. The repository is
public: no secrets are committed, and generated credentials live in `.local/` (gitignored).
