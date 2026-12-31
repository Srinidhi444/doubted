import "server-only";
import type { Db } from "./db-types";

// Production uses DATABASE_URL (Supabase). In development, if it isn't set, the
// same migrations run in an embedded Postgres stored in .data/.

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { default: postgres } = await import("postgres");
    const host = new URL(url).hostname;
    const local = host === "localhost" || host === "127.0.0.1";
    const sql = postgres(url, {
      prepare: false, // Supabase's transaction pooler
      ssl: local ? false : "require",
      max: 5,
      idle_timeout: 20,
      connect_timeout: 10,
    });
    return {
      async query<T>(text: string, params: unknown[] = []) {
        return (await sql.unsafe(text, params as never[])) as unknown as T[];
      },
    };
  }
  if (process.env.NODE_ENV === "production") throw new Error("DATABASE_URL is not set");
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
