import { mkdir, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Db } from "./db-types";

/** Embedded Postgres with the real migrations. Development and tests only. */
export async function openLocalDb(dataDir?: string, { seed = false, setup = "" } = {}): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  if (dataDir) await mkdir(dataDir, { recursive: true });
  const pg = await PGlite.create(dataDir);
  if (setup) await pg.exec(setup);
  await pg.exec("create table if not exists public.local_migrations (name text primary key)");
  const done = await pg.query<{ name: string }>("select name from public.local_migrations");
  const applied = new Set(done.rows.map((r) => r.name));
  const dir = path.join(process.cwd(), "supabase", "migrations");
  for (const name of (await readdir(dir)).sort()) {
    if (applied.has(name)) continue;
    await pg.exec(await readFile(path.join(dir, name), "utf8"));
    await pg.query("insert into public.local_migrations values ($1)", [name]);
  }
  if (seed) {
    await pg.exec(await readFile(path.join(process.cwd(), "supabase", "seed.sql"), "utf8"));
  }
  return {
    async query<T>(text: string, params: unknown[] = []) {
      return (await pg.query<T>(text, params)).rows;
    },
  };
}
