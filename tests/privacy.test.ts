import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  biggestUpsets, browseCountries, browseGoals, castVote, getOwnGoal, getPublicGoal, getQueue,
  getShareGoal, mostDoubted, reportGoal, requestConfirmation, setHideName, viewConfirmation,
  type Visitor,
} from "@/lib/service";
import { PAGE_SIZE } from "@/lib/config";
import { openTestDb, person, post, reset, type TestDb } from "./helpers";

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(() => db.close());
beforeEach(() => reset(db));

const doubt = async (slug: string, n = 5) => {
  for (let i = 0; i < n; i++) await castVote(db, person(), slug, false);
};
const browse = (who: Visitor, over = {}) => browseGoals(db, who, { sort: "new", ...over });
/** Everything the app sends about a goal to someone who doesn't own it. */
const publicViews = async (who: Visitor, slug: string) => ({
  goal: await getPublicGoal(db, who, slug),
  queue: await getQueue(db, who),
  newest: await browse(who),
  mostVoted: await browse(who, { sort: "voted" }),
  doubted: await mostDoubted(db, who),
  upsets: await biggestUpsets(db, who),
});

describe("hidden names", () => {
  it("never appear in any public response", async () => {
    const { slug, owner } = await post(db, person(), "Run a marathon", "IN", true);
    await doubt(slug);
    const token = await requestConfirmation(db, owner, {});
    const seen = JSON.stringify([
      await publicViews(person(), slug), await getShareGoal(db, slug), await viewConfirmation(db, person(), token),
    ]);
    expect(seen).toContain('"name":"Anonymous"');
    expect(seen).not.toMatch(/Asha|first_?name|hide_?name|ownName/i);
  });

  it("can be switched on and off by the owner only", async () => {
    const { slug, owner } = await post(db);
    const name = async () => (await getPublicGoal(db, person(), slug))!.name;
    expect(await name()).toBe("Asha");
    await setHideName(db, owner, true);
    expect(await name()).toBe("Anonymous");
    expect(await getOwnGoal(db, owner)).toMatchObject({ name: "Anonymous", ownName: "Asha", hideName: true });
    await expect(setHideName(db, person(), false)).rejects.toMatchObject({ code: "no_goal" });
    await expect(setHideName(db, owner, "no")).rejects.toMatchObject({ code: "bad_request" });
    expect(await name()).toBe("Anonymous");
    await setHideName(db, owner, false);
    expect(await name()).toBe("Asha");
  });

  it("shows older goals without a name as Anonymous, and they can still get votes", async () => {
    const { slug } = await post(db);
    await db.query("update public.goals set first_name = null where slug = $1", [slug]);
    await doubt(slug, 1);
    expect(await getPublicGoal(db, person(), slug)).toMatchObject({ name: "Anonymous" });
  });
});

describe("percents before voting", () => {
  it("never appear in any public response, and appear after voting", async () => {
    const { slug } = await post(db);
    await doubt(slug, 5);
    await castVote(db, person(), slug, true); // 83% doubt
    const me = person();
    const before = await publicViews(me, slug);
    expect(JSON.stringify(before)).not.toMatch(/83|"doubtPct":\d|believe|doubt_count/);
    expect(before.newest.goals[0]).toMatchObject({ slug, votes: 6, viewer: "new", result: null });
    expect(before.doubted[0]).toMatchObject({ slug, doubtPct: null });

    await castVote(db, me, slug, false);
    expect((await browse(me)).goals[0]).toMatchObject({ viewer: "voted", result: { total: 7, doubtPct: 86 } });
    expect((await mostDoubted(db, me))[0]).toMatchObject({ doubtPct: 86 });
    expect((await browse(person())).goals[0]!.result).toBeNull();
  });

  it("are shown to the owner once unlocked", async () => {
    const other = await post(db);
    const { slug, owner } = await post(db);
    await doubt(slug);
    const mine = async () => (await browse(owner)).goals.find((g) => g.slug === slug);
    expect(await mine()).toMatchObject({ viewer: "owner", result: null });
    await castVote(db, owner, other.slug, true);
    await getOwnGoal(db, owner);
    expect(await mine()).toMatchObject({ viewer: "owner", result: { doubtPct: 100 } });
  });

  it("stay out of the browse list even after voting closes", async () => {
    const { slug } = await post(db);
    await doubt(slug);
    await db.query("update public.goals set confirmed_at = now() where slug = $1", [slug]);
    expect((await browse(person())).goals[0]).toMatchObject({ stage: "done", result: null });
  });
});

describe("the browse page", () => {
  it("sorts by newest and by most votes, with examples last", async () => {
    await db.query(`insert into public.goals (slug, body, country, is_example, doubt_count, created_at)
      values ('example-one', 'Example goal', 'FR', true, 50, now() + interval '1 hour')`);
    const [a, b, c] = [await post(db), await post(db), await post(db)];
    await doubt(a.slug, 2);
    await doubt(b.slug, 1);
    const slugs = async (sort: "new" | "voted") => (await browse(person(), { sort })).goals.map((g) => g.slug);
    expect(await slugs("new")).toEqual([c.slug, b.slug, a.slug, "example-one"]);
    expect(await slugs("voted")).toEqual([a.slug, b.slug, c.slug, "example-one"]);
  });

  it("filters by country and leaves out hidden goals", async () => {
    const [india, brazil, gone] = [
      await post(db), await post(db, person(), "Learn piano", "BR"), await post(db, person(), "Learn chess", "US"),
    ];
    for (let i = 0; i < 3; i++) await reportGoal(db, person(), gone.slug);
    expect((await browse(person())).goals.map((g) => g.slug).sort()).toEqual([india.slug, brazil.slug].sort());
    expect((await browse(person(), { country: "BR" })).goals.map((g) => g.slug)).toEqual([brazil.slug]);
    expect((await browse(person(), { country: "US" })).goals).toEqual([]);
    expect((await browseCountries(db)).sort()).toEqual(["BR", "IN"]);
  });

  it("pages through every goal exactly once", async () => {
    await db.query(`insert into public.goals (slug, body, country, manage_hash)
      select 'bulk-goal-' || i, 'Goal number ' || i, 'IN', 'hash' || i from generate_series(1, $1::int) i`, [PAGE_SIZE * 2 + 3]);
    for (const sort of ["new", "voted"] as const) {
      const pages = [];
      for (const page of [1, 2, 3]) pages.push(await browse(person(), { sort, page }));
      expect(pages.map((p) => [p.goals.length, p.hasNext])).toEqual([[PAGE_SIZE, true], [PAGE_SIZE, true], [3, false]]);
      expect(new Set(pages.flatMap((p) => p.goals.map((g) => g.slug))).size).toBe(PAGE_SIZE * 2 + 3);
    }
    for (const page of [0, -4, NaN, 1.5]) expect((await browse(person(), { page })).page).toBe(1);
    expect((await browse(person(), { page: 99 })).goals).toEqual([]);
  });
});
