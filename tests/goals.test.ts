import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { castVote, claimGoal, countriesByGoals, createGoal, deleteOwnGoal, getPublicGoal } from "@/lib/service";
import { hashToken } from "@/lib/hash";
import { REVEAL_AT } from "@/lib/config";
import { openTestDb, person, post, reset, type TestDb } from "./helpers";

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(() => db.close());
beforeEach(() => reset(db));

const addExample = (slug = "example-one") =>
  db.query("insert into public.goals (slug, body, country, is_example) values ($1, 'Example goal', 'FR', true)", [slug]);
const vote = (slug: string, believes: boolean, who = person()) => castVote(db, who, slug, believes);

describe("goals", () => {
  it("allows one per visitor, even posted twice at once", async () => {
    const me = person();
    const tries = await Promise.allSettled([post(db, me), post(db, me)]);
    expect(tries.filter((t) => t.status === "fulfilled")).toHaveLength(1);
    await expect(post(db, me)).rejects.toMatchObject({ code: "already_posted" });
  });

  it("stores only the hash of the manage link", async () => {
    const { token } = await post(db);
    const [row] = await db.query<{ manage_hash: string }>("select * from public.goals");
    expect(row!.manage_hash).toBe(hashToken(token));
    expect(JSON.stringify(row)).not.toContain(token);
    await expect(claimGoal(db, person(), "wrong")).rejects.toMatchObject({ code: "bad_link" });
  });

  it("lets only the owner delete, removes the votes, and allows posting again", async () => {
    const { slug, owner } = await post(db);
    await vote(slug, true);
    await expect(deleteOwnGoal(db, person())).rejects.toMatchObject({ code: "no_goal" });
    await deleteOwnGoal(db, owner);
    expect(await getPublicGoal(db, person(), slug)).toBeNull();
    expect(await db.query("select 1 from public.votes")).toHaveLength(0);
    await post(db, owner);
  });

  it("rejects bad input", async () => {
    for (const input of [
      { goal: "", firstName: "A", country: "IN" }, { goal: "x".repeat(101), firstName: "A", country: "IN" },
      { goal: "Run", firstName: "A", country: "XX" }, { goal: "Run", firstName: "A", country: undefined },
      { goal: "Run", country: "IN" }, { goal: "Run", firstName: "  ", country: "IN" }, { goal: "Run", firstName: "x".repeat(31), country: "IN" },
      { goal: "Visit www.spam.com", firstName: "A", country: "IN" }, { goal: "Run", firstName: "<b>", country: "IN" },
    ])
      await expect(createGoal(db, person(), input)).rejects.toMatchObject({ code: "invalid_goal" });
    expect(await db.query("select 1 from public.goals")).toHaveLength(0);
  });

  it("shows visitors no result until they vote", async () => {
    const { slug, owner } = await post(db);
    for (let i = 0; i < 6; i++) await vote(slug, false);
    const me = person();
    expect(await getPublicGoal(db, me, slug)).toMatchObject({ viewer: "new", result: null });
    expect(await getPublicGoal(db, owner, slug)).toMatchObject({ viewer: "owner", result: null });
    await vote(slug, true, me);
    expect(await getPublicGoal(db, me, slug)).toMatchObject({ viewer: "voted", result: { total: 7, doubtPct: 86 } });
  });
});

it("counts countries without example goals", async () => {
  await addExample();
  await post(db, person(), "Learn piano", "IN");
  await post(db, person(), "Learn piano", "IN");
  await post(db, person(), "Learn piano", "BR");
  expect(await countriesByGoals(db)).toEqual([{ country: "IN", goals: 2 }, { country: "BR", goals: 1 }]);
});

describe("rate limits", () => {
  it("limits posting per network", async () => {
    const { ip } = person();
    for (let i = 0; i < 10; i++) await post(db, person({ ip }));
    await expect(post(db, person({ ip }))).rejects.toMatchObject({ code: "rate_limited" });
    await post(db);
  });

  it("limits voting per visitor", async () => {
    await addExample();
    const me = person();
    await vote("example-one", true, me);
    for (let i = 0; i < 39; i++) await vote("example-one", true, me).catch(() => {});
    await expect(vote("example-one", true, me)).rejects.toMatchObject({ code: "rate_limited" });
  });
});

describe("the database", () => {
  it("agrees with the app on the reveal date", async () => {
    const [row] = await db.query<{ ms: number }>("select extract(epoch from public.reveal_at())::float8 * 1000 as ms");
    expect(row!.ms).toBe(Date.parse(REVEAL_AT));
  });

  it("gives Supabase API roles no access to any table or function", async () => {
    const tables = await db.query<{ name: string; rls: boolean; open: boolean }>(
      `select c.relname as name, c.relrowsecurity as rls,
         has_table_privilege('anon', c.oid, 'select, insert, update, delete')
         or has_table_privilege('authenticated', c.oid, 'select, insert, update, delete') as open
       from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
         and c.relname <> 'local_migrations'`,
    );
    expect(tables.length).toBeGreaterThanOrEqual(6);
    for (const t of tables) expect(t, t.name).toMatchObject({ rls: true, open: false });
    const functions = await db.query<{ name: string }>(
      `select proname as name from pg_proc where pronamespace = 'public'::regnamespace
         and (has_function_privilege('anon', oid, 'execute') or has_function_privilege('authenticated', oid, 'execute'))`,
    );
    expect(functions).toEqual([]);
  });
});
