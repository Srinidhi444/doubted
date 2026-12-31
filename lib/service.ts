import type { Db } from "./db-types";
import { countryName, isCountry } from "./countries";
import { AppError, isErrorCode } from "./errors";
import { hashToken, newSlug, newToken } from "./hash";
import { checkGoal, checkName, checkNote, checkProofUrl } from "./moderation";
import { percent, toResult, type Result, type Stage } from "./result";
import { ANONYMOUS, MIN_VOTES_FOR_RESULT, PAGE_SIZE, VOTES_TO_UNLOCK } from "./config";

/** Who is asking. All values are already hashed. */
export type Visitor = { visitor: string; ip: string; ownerToken?: string | null };

export type Card = {
  slug: string;
  body: string;
  /** What the public may see: "Anonymous" when the owner hid their name or gave none. */
  name: string;
  /** Display name. Resolved on the server so every browser shows the same one. */
  country: string;
  isExample: boolean;
};
type GoalRow = {
  id: number;
  slug: string;
  body: string;
  first_name: string | null;
  hide_name: boolean;
  country: string;
  is_example: boolean;
  status: "live" | "hidden";
  believe_count: number;
  doubt_count: number;
  owner_votes: number;
  unlocked: boolean;
  stage: Stage;
};

const GOAL_COLS = `g.id::int as id, g.slug, g.body, g.first_name, g.hide_name, g.country, g.is_example, g.status,
  g.believe_count, g.doubt_count, g.owner_votes, g.unlocked_at is not null as unlocked,
  case when g.confirmed_at is not null then 'done'
       when now() >= public.reveal_at() then 'over' else 'open' end as stage`;

// The only way a row leaves this file, so a hidden name can't slip out elsewhere.
const toCard = (g: GoalRow): Card => ({
  slug: g.slug,
  body: g.body,
  name: (!g.hide_name && g.first_name) || ANONYMOUS,
  country: countryName(g.country),
  isExample: g.is_example,
});

/** Turns errors raised by the database rules into AppErrors. */
async function guarded<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    const e = error as { message?: string; code?: string; constraint?: string; constraint_name?: string };
    if (e.message && isErrorCode(e.message)) throw new AppError(e.message);
    if (e.code === "23505" && (e.constraint ?? e.constraint_name) === "votes_pkey")
      throw new AppError("already_voted");
    throw error;
  }
}

export async function rateLimit(db: Db, key: string, limit: number, seconds: number) {
  const [row] = await db.query<{ ok: boolean }>("select public.hit_rate_limit($1, $2, $3) as ok", [
    key, limit, seconds,
  ]);
  if (!row!.ok) throw new AppError("rate_limited");
}

export async function createGoal(
  db: Db,
  who: Visitor,
  input: { goal?: unknown; firstName?: unknown; hideName?: unknown; country?: unknown },
): Promise<{ slug: string; token: string }> {
  const goal = checkGoal(input.goal);
  if (!goal.ok) throw new AppError("invalid_goal", goal.message);
  const name = checkName(input.firstName);
  if (!name.ok) throw new AppError("invalid_goal", name.message);
  if (!isCountry(input.country)) throw new AppError("invalid_goal", "Choose your country.");

  if (input.hideName !== undefined && typeof input.hideName !== "boolean") throw new AppError("bad_request");

  await rateLimit(db, `post:${who.ip}`, 10, 3600);
  const slug = newSlug();
  const token = newToken();
  await guarded(() =>
    db.query("select public.create_goal($1, $2, $3, $4, $5, $6, $7)", [
      slug, goal.value, name.value, input.hideName ?? false, input.country, hashToken(token), who.visitor,
    ]),
  );
  return { slug, token };
}

export async function castVote(db: Db, who: Visitor, slug: string, believes: unknown) {
  if (typeof believes !== "boolean") throw new AppError("bad_request");
  await rateLimit(db, `vote:${who.visitor}`, 40, 60);
  await rateLimit(db, `vote:${who.ip}`, 300, 600);
  const rows = await guarded(() =>
    db.query(
      `insert into public.votes (goal_id, visitor_hash, believes)
       select id, $2, $3 from public.goals where slug = $1 returning goal_id`,
      [slug, who.visitor, believes],
    ),
  );
  if (rows.length === 0) throw new AppError("goal_unavailable");
}

export async function reportGoal(db: Db, who: Visitor, slug: string) {
  await rateLimit(db, `report:${who.ip}`, 15, 3600);
  await db.query(
    `insert into public.reports (goal_id, visitor_hash, ip_hash)
     select id, $2, $3 from public.goals where slug = $1 and not is_example
     on conflict do nothing`,
    [slug, who.visitor, who.ip],
  );
}

async function findOwnGoal(db: Db, who: Visitor): Promise<GoalRow | null> {
  const [row] = await db.query<GoalRow>(
    `select ${GOAL_COLS} from public.goals g
     where g.manage_hash = $1
        or g.id in (select goal_id from public.goal_owners where visitor_hash = $2)
     order by (g.manage_hash = $1) desc nulls last, g.id desc limit 1`,
    [who.ownerToken ? hashToken(who.ownerToken) : null, who.visitor],
  );
  return row ?? null;
}

export type OwnGoal = Card & {
  /** Their real name, for the owner's eyes only. Null on older goals without one. */
  ownName: string | null;
  hideName: boolean;
  hidden: boolean;
  unlocked: boolean;
  result: Result | null;
  stage: Stage;
  /** What happened to the latest confirmation link. */
  confirmation: "none" | "waiting" | "declined" | "confirmed";
};

/** The owner's goal. The result stays null until they have unlocked it. */
export async function getOwnGoal(db: Db, who: Visitor): Promise<OwnGoal | null> {
  const g = await findOwnGoal(db, who);
  if (!g) return null;
  const unlocked = g.unlocked || (await refreshUnlock(db, g.id, who.visitor));
  const [last] = await db.query<{ confirmed: boolean | null }>(
    "select confirmed from public.confirmations where goal_id = $1 order by id desc limit 1",
    [g.id],
  );
  return {
    ...toCard(g),
    ownName: g.first_name,
    hideName: g.hide_name,
    stage: g.stage,
    confirmation: !last ? "none"
      : last.confirmed === null ? "waiting"
      : last.confirmed ? "confirmed" : "declined",
    hidden: g.status === "hidden",
    unlocked,
    result: unlocked ? toResult(g.believe_count, g.doubt_count) : null,
  };
}

async function refreshUnlock(db: Db, goalId: number, visitor: string) {
  const [row] = await db.query<{ unlocked: boolean }>(
    "select public.refresh_unlock($1, $2) as unlocked",
    [goalId, visitor],
  );
  return row?.unlocked ?? false;
}

export type Queue = {
  cards: Card[];
  voted: number;
  needed: number;
  hasGoal: boolean;
  unlocked: boolean;
};

export async function getQueue(db: Db, who: Visitor): Promise<Queue> {
  const own = await findOwnGoal(db, who);
  const unlocked = own ? own.unlocked || (await refreshUnlock(db, own.id, who.visitor)) : false;
  const rows = await db.query<GoalRow>(
    `select ${GOAL_COLS} from public.open_goals($1) g
     order by g.is_example, g.believe_count + g.doubt_count, random() limit $2`,
    [who.visitor, VOTES_TO_UNLOCK],
  );
  const voted = own?.owner_votes ?? 0;
  return {
    cards: rows.map(toCard),
    voted,
    needed: Math.min(VOTES_TO_UNLOCK, voted + rows.length),
    hasGoal: own !== null,
    unlocked,
  };
}

type Viewer = "owner" | "voted" | "new";
type ViewerRow = { is_owner: boolean; has_voted: boolean };

/** How this visitor relates to a goal. Takes viewerParams as $1 and $2. */
const VIEWER_COLS = `
  (g.manage_hash = $1 or exists (select 1 from public.goal_owners o
     where o.goal_id = g.id and o.visitor_hash = $2)) is true as is_owner,
  exists (select 1 from public.votes v
     where v.goal_id = g.id and v.visitor_hash = $2) as has_voted`;
const viewerParams = (who: Visitor) => [who.ownerToken ? hashToken(who.ownerToken) : null, who.visitor];
const viewerOf = (g: ViewerRow): Viewer => (g.is_owner ? "owner" : g.has_voted ? "voted" : "new");
/** Whether a list may include the percent. Owners still have to unlock theirs first. */
const mayKnow = (g: GoalRow & ViewerRow) => g.has_voted || (g.is_owner && g.unlocked);

export type PublicGoal = Card & {
  viewer: Viewer;
  stage: Stage;
  /** Null while this visitor can still vote, so the page never leaks it. */
  result: Result | null;
};

export async function getPublicGoal(
  db: Db, who: Visitor, slug: string,
): Promise<PublicGoal | null> {
  const [g] = await db.query<GoalRow & ViewerRow>(
    `select ${GOAL_COLS}, ${VIEWER_COLS}
     from public.goals g where g.slug = $3 and g.status = 'live'`,
    [...viewerParams(who), slug],
  );
  if (!g) return null;
  const viewer = viewerOf(g);
  const show = viewer === "voted" || (viewer === "new" && g.stage !== "open");
  return { ...toCard(g), viewer, stage: g.stage, result: show ? toResult(g.believe_count, g.doubt_count) : null };
}

/** For the share image and link previews, which are public by design. */
export async function getShareGoal(db: Db, slug: string) {
  const [g] = await db.query<GoalRow>(
    `select ${GOAL_COLS} from public.goals g where g.slug = $1 and g.status = 'live'`,
    [slug],
  );
  return g ? { ...toCard(g), stage: g.stage, result: toResult(g.believe_count, g.doubt_count) } : null;
}

export async function claimGoal(db: Db, who: Visitor, token: unknown): Promise<string> {
  if (typeof token !== "string" || token.length > 100) throw new AppError("bad_link");
  await rateLimit(db, `claim:${who.ip}`, 30, 600);
  const [row] = await db.query<{ slug: string | null }>("select public.claim_goal($1, $2) as slug", [
    hashToken(token), who.visitor,
  ]);
  if (!row?.slug) throw new AppError("bad_link");
  return row.slug;
}

export async function deleteOwnGoal(db: Db, who: Visitor) {
  const own = await findOwnGoal(db, who);
  if (!own) throw new AppError("no_goal");
  await db.query("delete from public.goals where id = $1", [own.id]);
}

export async function setHideName(db: Db, who: Visitor, hide: unknown) {
  if (typeof hide !== "boolean") throw new AppError("bad_request");
  const own = await findOwnGoal(db, who);
  if (!own) throw new AppError("no_goal");
  await rateLimit(db, `name:${who.visitor}`, 30, 600);
  await db.query("update public.goals set hide_name = $2 where id = $1", [own.id, hide]);
}

export async function countriesByGoals(db: Db, limit = 20) {
  return db.query<{ country: string; goals: number }>(
    `select country, count(*)::int as goals from public.goals
     where status = 'live' and not is_example
     group by country order by goals desc, country limit $1`,
    [limit],
  );
}

export async function isRevealed(db: Db): Promise<boolean> {
  const [row] = await db.query<{ yes: boolean }>("select now() >= public.reveal_at() as yes");
  return row!.yes;
}

// ---------------------------------------------------------------- confirming

/** Creates a single-use link for someone the owner trusts. Returns its secret. */
export async function requestConfirmation(
  db: Db, who: Visitor, input: { note?: unknown; url?: unknown },
): Promise<string> {
  const own = await findOwnGoal(db, who);
  if (!own) throw new AppError("no_goal");
  const note = checkNote(input.note);
  if (!note.ok) throw new AppError("bad_request", note.message);
  const url = checkProofUrl(input.url);
  if (!url.ok) throw new AppError("bad_request", url.message);
  await rateLimit(db, `ask:${who.ip}`, 20, 3600);
  const token = newToken();
  await guarded(() =>
    db.query("select public.request_confirmation($1, $2, $3, $4)", [
      own.id, hashToken(token), note.value || null, url.value || null,
    ]),
  );
  return token;
}

const tokenHash = (token: unknown) => {
  if (typeof token !== "string" || token.length > 100) throw new AppError("bad_link");
  return hashToken(token);
};

export type ConfirmationRequest = { goal: Card; note: string | null; url: string | null };

/** Looking doesn't use the link up. Only answering does. */
export async function viewConfirmation(db: Db, who: Visitor, token: unknown): Promise<ConfirmationRequest> {
  const hash = tokenHash(token);
  await rateLimit(db, `confirm:${who.ip}`, 60, 600);
  const [row] = await db.query<GoalRow & { note: string | null; url: string | null; used: boolean }>(
    `select ${GOAL_COLS}, c.note, c.url, c.confirmed is not null as used
     from public.confirmations c join public.goals g on g.id = c.goal_id
     where c.token_hash = $1`,
    [hash],
  );
  if (!row) throw new AppError("bad_link");
  if (row.used) throw new AppError("link_used");
  if (row.status !== "live") throw new AppError("goal_unavailable");
  return { goal: toCard(row), note: row.note, url: row.url };
}

export async function answerConfirmation(db: Db, who: Visitor, token: unknown, confirmed: unknown) {
  if (typeof confirmed !== "boolean") throw new AppError("bad_request");
  const hash = tokenHash(token);
  await rateLimit(db, `confirm:${who.ip}`, 60, 600);
  await guarded(() =>
    db.query("select public.answer_confirmation($1, $2, $3, $4)", [
      hash, who.visitor, who.ownerToken ? hashToken(who.ownerToken) : null, confirmed,
    ]),
  );
}

// ---------------------------------------------------------------- statistics
// Every query here leaves out example and hidden goals.

export type RankedGoal = Card & {
  /** Null while this visitor could still vote on it. */
  doubtPct: number | null;
  total: number; done: boolean;
};

async function rankByDoubt(db: Db, who: Visitor, where: string, limit: number): Promise<RankedGoal[]> {
  const rows = await db.query<GoalRow & ViewerRow>(
    `select ${GOAL_COLS}, ${VIEWER_COLS} from public.goals g
     where g.status = 'live' and not g.is_example
       and g.believe_count + g.doubt_count >= $3 and ${where}
     order by g.doubt_count::float8 / (g.believe_count + g.doubt_count) desc,
       g.believe_count + g.doubt_count desc, g.id
     limit $4`,
    [...viewerParams(who), MIN_VOTES_FOR_RESULT, limit],
  );
  return rows.map((g) => ({
    ...toCard(g),
    total: g.believe_count + g.doubt_count,
    // Once voting has closed, the percent can't sway anyone.
    doubtPct: mayKnow(g) || g.stage !== "open"
      ? percent(g.doubt_count, g.believe_count + g.doubt_count) : null,
    done: g.stage === "done",
  }));
}

export const mostDoubted = (db: Db, who: Visitor, limit = 10) =>
  rankByDoubt(db, who, "g.doubt_count > 0", limit);

/** Finished goals that most voters had doubted. */
export const biggestUpsets = (db: Db, who: Visitor, limit = 10) =>
  rankByDoubt(db, who, "g.confirmed_at is not null and g.doubt_count > g.believe_count", limit);

export type RevealStats = { goals: number; finished: number; votes: number; rightPct: number | null };

/** A voter was right to believe in a confirmed goal, or to doubt any other. */
export async function revealStats(db: Db): Promise<RevealStats> {
  const [r] = await db.query<{ goals: number; finished: number; votes: number; right: number }>(
    `select count(*)::int as goals,
       (count(*) filter (where confirmed_at is not null))::int as finished,
       coalesce(sum(believe_count + doubt_count), 0)::int as votes,
       coalesce(sum(case when confirmed_at is not null then believe_count else doubt_count end), 0)::int as "right"
     from public.goals where status = 'live' and not is_example`,
  );
  const { goals, finished, votes, right } = r!;
  return { goals, finished, votes, rightPct: votes === 0 ? null : percent(right, votes) };
}

// ---------------------------------------------------------------- browsing

export type BrowseGoal = Card & {
  viewer: Viewer;
  stage: Stage;
  votes: number;
  /** Null until this visitor has voted. */
  result: Result | null;
};
export type BrowseSort = "new" | "voted";
export type BrowsePage = { goals: BrowseGoal[]; page: number; hasNext: boolean };

const BROWSE_ORDER: Record<BrowseSort, string> = {
  new: "g.is_example, g.created_at desc, g.id desc",
  voted: "g.is_example, g.believe_count + g.doubt_count desc, g.id desc",
};

export async function browseGoals(
  db: Db, who: Visitor, opts: { sort: BrowseSort; country?: string | null; page?: number },
): Promise<BrowsePage> {
  const page = Math.min(Math.max(1, Math.trunc(opts.page ?? 1) || 1), 10_000);
  const rows = await db.query<GoalRow & ViewerRow>(
    `select ${GOAL_COLS}, ${VIEWER_COLS} from public.goals g
     where g.status = 'live' and ($3::text is null or g.country = $3)
     order by ${BROWSE_ORDER[opts.sort]} limit $4 offset $5`,
    [...viewerParams(who), opts.country ?? null, PAGE_SIZE + 1, (page - 1) * PAGE_SIZE],
  );
  return {
    page,
    hasNext: rows.length > PAGE_SIZE,
    goals: rows.slice(0, PAGE_SIZE).map((g) => ({
      ...toCard(g),
      viewer: viewerOf(g),
      stage: g.stage,
      votes: g.believe_count + g.doubt_count,
      result: mayKnow(g) ? toResult(g.believe_count, g.doubt_count) : null,
    })),
  };
}

export async function browseCountries(db: Db): Promise<string[]> {
  const rows = await db.query<{ country: string }>(
    "select distinct country from public.goals where status = 'live'",
  );
  return rows.map((r) => r.country);
}
