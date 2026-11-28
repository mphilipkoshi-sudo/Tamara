import { defineConfig } from "drizzle-kit";

// Used only for developer tooling (`npx drizzle-kit export`, `drizzle-kit studio`).
// Runtime never needs the CLI: src/lib/db/migrate.ts creates tables IF NOT EXISTS.
export default defineConfig({
  dialect: "turso",
  schema: "./src/lib/db/schema.ts",
  dbCredentials: {
    url: process.env.DATABASE_URL || "file:./data/tamra.db",
    authToken: process.env.DATABASE_AUTH_TOKEN || undefined,
  },
});
