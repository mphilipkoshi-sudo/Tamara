import "server-only";

import type { Client } from "@libsql/client";
import { DDL } from "./ddl";

/**
 * Runtime migration: no CLI step needed.
 * - Creates every table and index IF NOT EXISTS (idempotent, safe on every cold start).
 * - Snapshot tables (everything the sync fills) are disposable: when SNAPSHOT_SCHEMA_VERSION changes,
 *   they are dropped and recreated, and the next sync refills them. App tables (users, audit_events)
 *   are NEVER dropped; add columns to them with explicit ALTERs in APP_MIGRATIONS below.
 */

/** Bump when a snapshot table's columns change. */
export const SNAPSHOT_SCHEMA_VERSION = "1";

export const SNAPSHOT_TABLES = [
  "owners",
  "companies",
  "contacts",
  "deals",
  "products",
  "sales_orders",
  "sales_order_lines",
  "purchase_orders",
  "purchase_order_lines",
  "suppliers",
  "erp_customers",
  "invoices",
  "payments",
  "bills",
  "pnl_months",
  "employees",
  "campaigns",
  "campaign_insights",
  "sales_targets",
  "teams_channels",
  "teams_messages",
] as const;

/** Ordered, idempotent migrations for app tables. Each runs once (tracked in schema_meta). */
const APP_MIGRATIONS: { id: string; sql: string[] }[] = [
  // e.g. { id: "app-002-users-mfa", sql: ["ALTER TABLE users ADD COLUMN mfa_secret text"] },
];

export async function migrate(client: Client): Promise<void> {
  await client.execute("CREATE TABLE IF NOT EXISTS `schema_meta` (`key` text PRIMARY KEY NOT NULL, `value` text NOT NULL)");
  const cur = await client.execute({ sql: "SELECT value FROM schema_meta WHERE key = ?", args: ["snapshot_version"] });
  const current = cur.rows[0]?.value as string | undefined;

  const stmts: string[] = [];
  if (current !== undefined && current !== SNAPSHOT_SCHEMA_VERSION) {
    for (const t of SNAPSHOT_TABLES) stmts.push(`DROP TABLE IF EXISTS \`${t}\``);
  }
  stmts.push(...DDL);
  await client.batch(
    [
      ...stmts,
      {
        sql: "INSERT INTO schema_meta (key, value) VALUES ('snapshot_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        args: [SNAPSHOT_SCHEMA_VERSION],
      },
    ],
    "write",
  );

  for (const m of APP_MIGRATIONS) {
    const done = await client.execute({ sql: "SELECT 1 FROM schema_meta WHERE key = ?", args: [`migration:${m.id}`] });
    if (done.rows.length) continue;
    await client.batch(
      [...m.sql, { sql: "INSERT INTO schema_meta (key, value) VALUES (?, ?)", args: [`migration:${m.id}`, new Date().toISOString()] }],
      "write",
    );
  }
}
