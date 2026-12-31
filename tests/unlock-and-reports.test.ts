import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { castVote, countriesByGoals, getOwnGoal, getPublicGoal, getQueue, getShareGoal, reportGoal } from "@/lib/service";
import { counts, openTestDb, person, post, reset, type TestDb } from "./helpers";

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(() => db.close());
beforeEach(() => reset(db));

const addExample = (slug = "example-one") =>
  db.query("insert into public.goals (slug, body, country, is_example) values ($1, 'Example goal', 'FR', true)", [slug]);
const vote = (slug: string, believes: boolean, who = person()) => castVote(db, who, slug, believes);

describe("the 5-vote unlock", () => {
  it("unlocks on the fifth vote and not before", async () => {
    const goals = [];
    for (let i = 0; i < 7; i++) goals.push(await post(db));
    const { owner } = await post(db);
    for (let i = 0; i < 5; i++) {
      expect(await getOwnGoal(db, owner)).toMatchObject({ unlocked: false, result: null });
      expect(await getQueue(db, owner)).toMatchObject({ voted: i, needed: 5, unlocked: false });
      await vote(goals[i]!.slug, true, owner);
    }
    expect(await getOwnGoal(db, owner)).toMatchObject({ unlocked: true, result: { total: 0, doubtPct: null } });
  });

  it("doesn't count votes cast before posting", async () => {
    const goals = [];
    for (let i = 0; i < 8; i++) goals.push(await post(db));
    const me = person();
    await vote(goals[0]!.slug, true, me);
    const { owner } = await post(db, me);
    expect(await getQueue(db, owner)).toMatchObject({ voted: 0, needed: 5, unlocked: false });
  });

  it("unlocks after voting on every goal when fewer than 5 exist", async () => {
    const [a, b] = [await post(db), await post(db)];
    const { owner } = await post(db);
    expect(await getQueue(db, owner)).toMatchObject({ needed: 2, unlocked: false });
    await vote(a.slug, true, owner);
    expect(await getOwnGoal(db, owner)).toMatchObject({ unlocked: false });
    await vote(b.slug, true, owner);
    expect(await getOwnGoal(db, owner)).toMatchObject({ unlocked: true });
  });

  it("stays unlocked when new goals arrive later", async () => {
    const { owner } = await post(db);
    expect(await getOwnGoal(db, owner)).toMatchObject({ unlocked: true });
    await post(db);
    expect(await getOwnGoal(db, owner)).toMatchObject({ unlocked: true });
  });

  it("keeps the percent back until 5 votes are in", async () => {
    const { slug } = await post(db);
    for (let i = 0; i < 4; i++) await vote(slug, false);
    expect((await getShareGoal(db, slug))!.result).toEqual({ total: 4, doubtPct: null });
    await vote(slug, true);
    expect((await getShareGoal(db, slug))!.result).toEqual({ total: 5, doubtPct: 80 });
  });
});

describe("reporting", () => {
  it("hides a goal after 3 separate reports", async () => {
    const { slug, owner } = await post(db);
    await reportGoal(db, person(), slug);
    await reportGoal(db, person(), slug);
    expect((await counts(db, slug))!.status).toBe("live");
    await reportGoal(db, person(), slug);
    expect((await counts(db, slug))!.status).toBe("hidden");

    expect(await getPublicGoal(db, person(), slug)).toBeNull();
    expect(await getShareGoal(db, slug)).toBeNull();
    expect((await getQueue(db, person())).cards).toHaveLength(0);
    expect(await countriesByGoals(db)).toHaveLength(0);
    await expect(vote(slug, true)).rejects.toMatchObject({ code: "goal_unavailable" });
    expect(await getOwnGoal(db, owner)).toMatchObject({ hidden: true });
  });

  it("counts a browser once and a network once", async () => {
    const { slug } = await post(db);
    const a = person();
    for (let i = 0; i < 4; i++) await reportGoal(db, a, slug);
    for (let i = 0; i < 4; i++) await reportGoal(db, person({ ip: a.ip }), slug);
    expect((await counts(db, slug))!.status).toBe("live");
  });

  it("hides the goal when all three reports land together", async () => {
    const { slug } = await post(db);
    await Promise.all([1, 2, 3].map(() => reportGoal(db, person(), slug)));
    expect((await counts(db, slug))!.status).toBe("hidden");
  });

  it("needs 3 new reports after a review restores the goal", async () => {
    const { slug } = await post(db);
    for (let i = 0; i < 3; i++) await reportGoal(db, person(), slug);
    await db.query("select public.review_goal($1, true)", [slug]);
    await reportGoal(db, person(), slug);
    expect((await counts(db, slug))!.status).toBe("live");
  });

  it("stops showing a goal to the person who reported it", async () => {
    const { slug } = await post(db);
    const me = person();
    await reportGoal(db, me, slug);
    expect((await getQueue(db, me)).cards).toHaveLength(0);
  });
});

describe("the queue", () => {
  it("serves the fewest votes first, skips seen goals and puts examples last", async () => {
    await addExample();
    const [a, b, c] = [await post(db), await post(db), await post(db)];
    await vote(a.slug, true);
    await vote(a.slug, true);
    await vote(b.slug, true);
    const me = person();
    expect((await getQueue(db, me)).cards.map((g) => g.slug)).toEqual([c.slug, b.slug, a.slug, "example-one"]);
    await vote(c.slug, false, me);
    expect((await getQueue(db, me)).cards.map((g) => g.slug)).toEqual([b.slug, a.slug, "example-one"]);
  });
});

