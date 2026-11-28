import "server-only";

import { mkdirSync } from "node:fs";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "./schema";
import { migrate } from "./migrate";

export type Db = LibSQLDatabase<typeof schema>;

const DEFAULT_URL = "file:./data/tamra.db";

function makeClient(): Client {
  const url = process.env.DATABASE_URL || DEFAULT_URL;
  if (url.startsWith("file:")) {
    // Make sure ./data exists for the local file DB.
    const file = url.slice("file:".length);
    if (file && file !== ":memory:") mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  }
  return createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN || undefined });
}

// Survive Next.js dev hot reloads: keep one client per process.
const g = globalThis as unknown as { __tamraDb?: { client: Client; db: Db; ready: Promise<void> } };

function init() {
  if (!g.__tamraDb) {
    const client = makeClient();
    const db = drizzle(client, { schema });
    const ready = migrate(client).catch((err) => {
      g.__tamraDb = undefined; // retry on next call
      throw err;
    });
    g.__tamraDb = { client, db, ready };
  }
  return g.__tamraDb;
}

/** Drizzle DB, migrated lazily on first use. Always `await getDb()` before querying. */
export async function getDb(): Promise<Db> {
  const s = init();
  await s.ready;
  return s.db;
}

/** Raw libSQL client (migrated), for batch writes and PRAGMA checks. */
export async function getClient(): Promise<Client> {
  const s = init();
  await s.ready;
  return s.client;
}
