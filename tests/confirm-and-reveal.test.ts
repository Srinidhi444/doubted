import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  answerConfirmation, biggestUpsets, castVote, createGoal, getOwnGoal, getPublicGoal, getQueue,
  isRevealed, mostDoubted, reportGoal, requestConfirmation, revealStats, viewConfirmation,
} from "@/lib/service";
import { checkNote, checkProofUrl } from "@/lib/moderation";
import { shareLine } from "@/lib/result";
import { openTestDb, person, post, reset, type TestDb } from "./helpers";

let db: TestDb;
beforeAll(async () => {
  db = await openTestDb();
});
afterAll(() => db.close());
beforeEach(() => reset(db));

async function votes(slug: string, believe: number, doubt: number) {
  for (let i = 0; i < believe + doubt; i++) await castVote(db, person(), slug, i < believe);
}
async function finish(goal: Awaited<ReturnType<typeof post>>) {
  await answerConfirmation(db, person(), await requestConfirmation(db, goal.owner, {}), true);
}

describe("confirming a goal", () => {
  it("shows the proof, marks the goal done, and works only once", async () => {
    const { slug, owner } = await post(db);
    const token = await requestConfirmation(db, owner, { note: "Ran it in 4:12", url: "https://race.example/42" });
    const friend = person();
    for (let i = 0; i < 2; i++)
      expect(await viewConfirmation(db, friend, token)).toMatchObject({
        goal: { slug }, note: "Ran it in 4:12", url: "https://race.example/42",
      });
    await answerConfirmation(db, friend, token, true);
    expect(await getOwnGoal(db, owner)).toMatchObject({ stage: "done", confirmation: "confirmed" });
    await expect(answerConfirmation(db, friend, token, false)).rejects.toMatchObject({ code: "link_used" });
    await expect(viewConfirmation(db, friend, token)).rejects.toMatchObject({ code: "link_used" });
    await expect(requestConfirmation(db, owner, {})).rejects.toMatchObject({ code: "already_done" });
  });

  it("accepts one answer when two arrive together", async () => {
    const { owner } = await post(db);
    const token = await requestConfirmation(db, owner, {});
    const tries = await Promise.allSettled([true, false].map((a) => answerConfirmation(db, person(), token, a)));
    expect(tries.filter((t) => t.status === "fulfilled")).toHaveLength(1);
  });

  it("lets the owner ask again after a decline, and replaces unanswered links", async () => {
    const { owner } = await post(db);
    await answerConfirmation(db, person(), await requestConfirmation(db, owner, {}), false);
    expect(await getOwnGoal(db, owner)).toMatchObject({ stage: "open", confirmation: "declined" });
    const old = await requestConfirmation(db, owner, {});
    const fresh = await requestConfirmation(db, owner, {});
    expect(await getOwnGoal(db, owner)).toMatchObject({ confirmation: "waiting" });
    await expect(answerConfirmation(db, person(), old, true)).rejects.toMatchObject({ code: "bad_link" });
    await answerConfirmation(db, person(), fresh, true);
    expect(await getOwnGoal(db, owner)).toMatchObject({ stage: "done" });
  });

  it("stops owners confirming their own goal", async () => {
    const { owner } = await post(db);
    const token = await requestConfirmation(db, owner, {});
    await expect(answerConfirmation(db, owner, token, true)).rejects.toMatchObject({ code: "own_confirmation" });
    await expect(
      answerConfirmation(db, person({ ownerToken: owner.ownerToken }), token, true),
    ).rejects.toMatchObject({ code: "own_confirmation" });
    await expect(requestConfirmation(db, person(), {})).rejects.toMatchObject({ code: "no_goal" });
  });

  it("closes voting on done goals and shows everyone the result", async () => {
    const goal = await post(db);
    await votes(goal.slug, 1, 4);
    await finish(goal);
    await expect(castVote(db, person(), goal.slug, true)).rejects.toMatchObject({ code: "voting_closed" });
    expect((await getQueue(db, person())).cards).toHaveLength(0);
    expect(await getPublicGoal(db, person(), goal.slug)).toMatchObject({ stage: "done", result: { doubtPct: 80 } });
  });

  it("checks proof notes and links", () => {
    expect(checkNote("See www.example.com or call 98765 43210").ok).toBe(true);
    expect(checkNote("x".repeat(281)).ok).toBe(false);
    expect(checkNote("kill yourself, you faggot").ok).toBe(false);
    expect(checkProofUrl("https://example.com/a").ok).toBe(true);
    for (const bad of ["javascript:alert(1)", "http://example.com", "https://a:b@example.com", "nope", 7])
      expect(checkProofUrl(bad).ok, String(bad)).toBe(false);
  });
});

describe("leaderboards", () => {
  it("ranks real goals with enough votes by percent doubted", async () => {
    const [a, b, few, hidden] = [await post(db), await post(db), await post(db), await post(db)];
    await votes(a.slug, 2, 3);
    await votes(b.slug, 1, 5);
    await votes(few.slug, 0, 4);
    await votes(hidden.slug, 0, 5);
    for (let i = 0; i < 3; i++) await reportGoal(db, person(), hidden.slug);
    await db.query(`insert into public.goals (slug, body, country, is_example, doubt_count)
      values ('example-one', 'Example goal', 'FR', true, 50)`);
    expect((await mostDoubted(db, person())).map((g) => g.slug)).toEqual([b.slug, a.slug]);
  });

  it("lists upsets only for confirmed goals most people doubted", async () => {
    const [big, small, expected, unfinished] = [await post(db), await post(db), await post(db), await post(db)];
    await votes(big.slug, 0, 5);
    await votes(small.slug, 2, 3);
    await votes(expected.slug, 4, 1);
    await votes(unfinished.slug, 0, 6);
    for (const g of [small, big, expected]) await finish(g);
    expect((await biggestUpsets(db, person())).map((g) => g.slug)).toEqual([big.slug, small.slug]);
  });
});

describe("the reveal", () => {
  it("counts how often voters were right, without examples", async () => {
    expect(await revealStats(db)).toEqual({ goals: 0, finished: 0, votes: 0, rightPct: null });
    const [done, not] = [await post(db), await post(db)];
    await votes(done.slug, 1, 4); // 1 right
    await votes(not.slug, 2, 3); // 3 right
    await finish(done);
    await db.query(`insert into public.goals (slug, body, country, is_example, doubt_count)
      values ('example-one', 'Example goal', 'FR', true, 50)`);
    expect(await revealStats(db)).toEqual({ goals: 2, finished: 1, votes: 10, rightPct: 40 });
  });

  it("closes posting and voting when the date arrives, and still allows confirming", async () => {
    const goal = await post(db);
    await votes(goal.slug, 0, 5);
    expect(await isRevealed(db)).toBe(false);
    const setDate = (sql: string) => db.query(
      `create or replace function public.reveal_at() returns timestamptz
       language sql stable set search_path = '' as $$ select ${sql} $$`);
    await setDate("now()");
    try {
      expect(await isRevealed(db)).toBe(true);
      await expect(castVote(db, person(), goal.slug, true)).rejects.toMatchObject({ code: "voting_closed" });
      await expect(createGoal(db, person(), { goal: "Run", firstName: "Asha", country: "IN" })).rejects.toMatchObject({ code: "posting_closed" });
      expect(await getPublicGoal(db, person(), goal.slug)).toMatchObject({ stage: "over", result: { doubtPct: 100 } });
      await finish(goal);
      expect(await getOwnGoal(db, goal.owner)).toMatchObject({ stage: "done" });
    } finally {
      await setDate("timestamptz '2027-12-31 00:00:00+00'");
    }
  });

  it("words the share line for finished and expired goals", () => {
    const r = { total: 10, doubtPct: 80 };
    expect(shareLine(r, "done")).toBe("80% of strangers thought I'd fail. I did it.");
    expect(shareLine(r, "over")).toBe("80% of strangers thought I'd fail.");
    expect(shareLine({ total: 10, doubtPct: 20 }, "done")).toBe("80% of strangers believed in me. I did it.");
  });
});
