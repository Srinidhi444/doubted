import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import type { Db } from "@/lib/db-types";
import { openLocalDb } from "@/lib/local-db";
import { hashToken } from "@/lib/hash";
import { createGoal, type Visitor } from "@/lib/service";

// Same starting point as a Supabase project: API roles that get access to
// everything new in public unless a migration takes it away.
const SUPABASE_ROLES = `
  do $$ begin
    if not exists (select 1 from pg_roles where rolname = 'anon') then
      create role anon; create role authenticated;
    end if;
  end $$;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;`;

export type TestDb = Db & { close: () => Promise<void> };

/** Embedded Postgres by default, or a real server with TEST_DATABASE_URL. */
export async function openTestDb(): Promise<TestDb> {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return { ...(await openLocalDb(undefined, { setup: SUPABASE_ROLES })), close: async () => {} };

  const { default: postgres } = await import("postgres");
  const name = `test_${randomBytes(6).toString("hex")}`;
  const admin = postgres(url, { max: 1 });
  await admin.unsafe(`create database ${name}`);
  const target = new URL(url);
  target.pathname = `/${name}`;
  const sql = postgres(target.href, { prepare: false, max: 10, onnotice: () => {} });
  // Test files start together and roles are shared by the whole server.
  await admin.begin(async (tx) => {
    await tx.unsafe("select pg_advisory_xact_lock(1)");
    await sql.unsafe(SUPABASE_ROLES);
  });
  for (const file of readdirSync("supabase/migrations").sort())
    await sql.unsafe(readFileSync(`supabase/migrations/${file}`, "utf8"));
  return {
    query: async <T>(text: string, params: unknown[] = []) =>
      (await sql.unsafe(text, params as never[])) as unknown as T[],
    close: async () => {
      await sql.end();
      await admin.unsafe(`drop database ${name}`);
      await admin.end();
    },
  };
}

let n = 0;
/** A new browser on its own network. */
export const person = (over: Partial<Visitor> = {}): Visitor => ({
  visitor: hashToken(`visitor-${++n}-${Math.random()}`),
  ip: hashToken(`ip-${n}-${Math.random()}`),
  ...over,
});

export async function post(db: Db, who = person(), goal = "Run a marathon", country = "IN", hideName = false) {
  const { slug, token } = await createGoal(db, who, { goal, firstName: "Asha", hideName, country });
  return { slug, token, owner: { ...who, ownerToken: token } };
}

export const reset = (db: Db) =>
  Promise.all([db.query("delete from public.goals"), db.query("delete from public.rate_limits")]);

export const counts = async (db: Db, slug: string) =>
  (await db.query<{ b: number; d: number; status: string }>(
    "select believe_count as b, doubt_count as d, status from public.goals where slug = $1", [slug],
  ))[0];
