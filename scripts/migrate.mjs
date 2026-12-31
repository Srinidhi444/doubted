// Applies the files in supabase/migrations/ that haven't run yet, each in its
// own transaction. Uses the same history table as the Supabase CLI.
//   npx vercel env run -e production -- node scripts/migrate.mjs
import { readdirSync, readFileSync } from "node:fs";
import postgres from "postgres";

const raw = process.env.POSTGRES_URL_NON_POOLING || process.env.DATABASE_URL;
if (!raw) throw new Error("Set POSTGRES_URL_NON_POOLING or DATABASE_URL");
const url = new URL(raw);
url.search = "";
const local = ["localhost", "127.0.0.1"].includes(url.hostname);
const sql = postgres(url.href, {
  max: 1, prepare: false, ssl: local ? false : "require", connect_timeout: 15, onnotice: () => {},
});
try {
  await sql.unsafe(`create schema if not exists supabase_migrations;
    create table if not exists supabase_migrations.schema_migrations
      (version text primary key, statements text[], name text);`);
  const done = new Set((await sql`select version from supabase_migrations.schema_migrations`).map((r) => r.version));
  for (const file of readdirSync("supabase/migrations").sort()) {
    const [, version, name] = file.match(/^(\d+)_(.+)\.sql$/);
    if (done.has(version)) { console.log(`already applied  ${file}`); continue; }
    const text = readFileSync(`supabase/migrations/${file}`, "utf8");
    await sql.begin(async (tx) => {
      await tx.unsafe(text);
      await tx`insert into supabase_migrations.schema_migrations (version, statements, name)
        values (${version}, ${[text]}, ${name})`;
    });
    console.log(`applied          ${file}`);
  }
  const tables = await sql`select c.relname as table, c.relrowsecurity as rls,
      has_table_privilege('anon', c.oid, 'select,insert,update,delete') as anon,
      has_table_privilege('authenticated', c.oid, 'select,insert,update,delete') as authenticated
    from pg_class c where relnamespace = 'public'::regnamespace and relkind = 'r' order by 1`;
  console.table(tables.map((t) => ({ ...t })));
} finally {
  await sql.end();
}
