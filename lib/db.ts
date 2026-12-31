import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import type { Db } from "./db-types";

// Production uses DATABASE_URL, or the POSTGRES_URL that Vercel's Supabase
// integration sets. In development, if it isn't set, the
// same migrations run in an embedded Postgres stored in .data/.

async function connect(): Promise<Db> {
  const raw = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (raw) {
    const url = new URL(raw);
    // Integrations append options such as "supa=...", which would otherwise be
    // sent to Postgres as unknown settings.
    url.search = "";
    const { default: postgres } = await import("postgres");
    const host = url.hostname;
    const local = host === "localhost" || host === "127.0.0.1";
    const sql = postgres(url.href, {
      prepare: false, // Supabase's transaction pooler
      ssl: local ? false : "require",
      max: 5,
      idle_timeout: 10,
      connect_timeout: 10,
    });
    // Vercel freezes idle functions, which would leave dead connections for the
    // next visitor to wait on. This keeps one awake just long enough to close them.
    attachDatabasePool(sql);
    return {
      async query<T>(text: string, params: unknown[] = []) {
        return (await sql.unsafe(text, params as never[])) as unknown as T[];
      },
    };
  }
  if (process.env.NODE_ENV === "production") throw new Error("DATABASE_URL or POSTGRES_URL must be set");
  const { openLocalDb } = await import("./local-db");
  return openLocalDb(".data/pg", { seed: true });
}

const cache = globalThis as unknown as { __db?: Promise<Db> };

export function getDb(): Promise<Db> {
  cache.__db ??= connect().catch((error) => {
    cache.__db = undefined;
    throw error;
  });
  return cache.__db;
}
