import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { castVote, claimGoal, getOwnGoal, getQueue } from "@/lib/service";
import { counts, openTestDb, person, post, reset, type TestDb } from "./helpers";

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(() => db.close());
beforeEach(() => reset(db));

const vote = (slug: string, believes: boolean, who = person()) => castVote(db, who, slug, believes);

describe("duplicate votes", () => {
  it("counts one vote per visitor and rejects the second, even with another answer", async () => {
    const { slug } = await post(db);
    const voter = person();
    await vote(slug, false, voter);
    await expect(vote(slug, false, voter)).rejects.toMatchObject({ code: "already_voted" });
    await expect(vote(slug, true, voter)).rejects.toMatchObject({ code: "already_voted" });
    expect(await counts(db, slug)).toMatchObject({ b: 0, d: 1 });
  });

  it("holds when the same visitor votes many times at once", async () => {
    const { slug } = await post(db);
    const voter = person();
    const tries = await Promise.allSettled(Array.from({ length: 8 }, () => vote(slug, true, voter)));
    expect(tries.filter((t) => t.status === "fulfilled")).toHaveLength(1);
    expect(await counts(db, slug)).toMatchObject({ b: 1, d: 0 });
  });

  it("counts every one of many different voters voting at once", async () => {
    const { slug } = await post(db);
    await Promise.all(Array.from({ length: 30 }, (_, i) => vote(slug, i % 3 === 0)));
    expect(await counts(db, slug)).toMatchObject({ b: 10, d: 20 });
  });

  it("survives owners voting on each other at the same moment", async () => {
    for (let i = 0; i < 10; i++) {
      const [a, b] = [await post(db), await post(db)];
      await Promise.all([vote(a.slug, true, b.owner), vote(b.slug, true, a.owner)]);
      expect(await counts(db, a.slug)).toMatchObject({ b: 1 });
    }
  });
});

describe("self-voting", () => {
  it("rejects the owner's vote", async () => {
    const { slug, owner } = await post(db);
    await expect(vote(slug, true, owner)).rejects.toMatchObject({ code: "own_goal" });
    expect(await counts(db, slug)).toMatchObject({ b: 0, d: 0 });
  });

  it("is blocked by the database itself, not only the app", async () => {
    const { slug, owner } = await post(db);
    await expect(
      db.query("insert into public.votes select id, $2, true from public.goals where slug = $1", [slug, owner.visitor]),
    ).rejects.toThrow("own_goal");
  });

  it("covers a second device opened with the manage link, and takes back its earlier vote", async () => {
    const { slug, token } = await post(db);
    const phone = person();
    await vote(slug, true, phone);
    await claimGoal(db, phone, token);
    expect(await counts(db, slug)).toMatchObject({ b: 0, d: 0 });
    await expect(vote(slug, true, phone)).rejects.toMatchObject({ code: "own_goal" });
    expect(await getOwnGoal(db, phone)).toMatchObject({ slug });
  });

  it("never offers owners their own goal", async () => {
    const { owner, slug } = await post(db);
    await post(db);
    const { cards } = await getQueue(db, owner);
    expect(cards.map((c) => c.slug)).not.toContain(slug);
    expect(cards).toHaveLength(1);
  });
});

