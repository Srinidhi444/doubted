import type { Db } from "./db-types";
import { countryName, isCountry } from "./countries";
import { AppError, isErrorCode } from "./errors";
import { hashToken, newSlug, newToken } from "./hash";
import { checkGoal, checkName } from "./moderation";
import { toResult, type Result } from "./result";
import { VOTES_TO_UNLOCK } from "./config";

/** Who is asking. All values are already hashed. */
export type Visitor = { visitor: string; ip: string; ownerToken?: string | null };

export type Card = {
  slug: string;
  body: string;
  firstName: string | null;
  /** Display name. Resolved on the server so every browser shows the same one. */
  country: string;
  isExample: boolean;
};
type GoalRow = {
  id: number;
  slug: string;
  body: string;
  first_name: string | null;
  country: string;
  is_example: boolean;
  status: "live" | "hidden";
  believe_count: number;
  doubt_count: number;
  owner_votes: number;
  unlocked: boolean;
};

const GOAL_COLS = `g.id::int as id, g.slug, g.body, g.first_name, g.country, g.is_example, g.status,
  g.believe_count, g.doubt_count, g.owner_votes, g.unlocked_at is not null as unlocked`;

const toCard = (g: GoalRow): Card => ({
  slug: g.slug,
  body: g.body,
  firstName: g.first_name,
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
  input: { goal?: unknown; firstName?: unknown; country?: unknown },
): Promise<{ slug: string; token: string }> {
  const goal = checkGoal(input.goal);
  if (!goal.ok) throw new AppError("invalid_goal", goal.message);
  const name = checkName(input.firstName);
  if (!name.ok) throw new AppError("invalid_goal", name.message);
  if (!isCountry(input.country)) throw new AppError("invalid_goal", "Choose your country.");

  await rateLimit(db, `post:${who.ip}`, 10, 3600);
  const slug = newSlug();
  const token = newToken();
  await guarded(() =>
    db.query("select public.create_goal($1, $2, $3, $4, $5, $6)", [
      slug, goal.value, name.value || null, input.country, hashToken(token), who.visitor,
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

export type OwnGoal = Card & { hidden: boolean; unlocked: boolean; result: Result | null };

/** The owner's goal. The result stays null until they have unlocked it. */
export async function getOwnGoal(db: Db, who: Visitor): Promise<OwnGoal | null> {
  const g = await findOwnGoal(db, who);
  if (!g) return null;
  const unlocked = g.unlocked || (await refreshUnlock(db, g.id, who.visitor));
  return {
    ...toCard(g),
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

export type PublicGoal = Card & {
  viewer: "owner" | "voted" | "new";
  /** Null while this visitor can still vote, so the page never leaks it. */
  result: Result | null;
};

export async function getPublicGoal(
  db: Db, who: Visitor, slug: string, votingClosed = false,
): Promise<PublicGoal | null> {
  const [g] = await db.query<GoalRow & { is_owner: boolean; has_voted: boolean }>(
    `select ${GOAL_COLS},
       (g.manage_hash = $2 or exists (select 1 from public.goal_owners o
          where o.goal_id = g.id and o.visitor_hash = $3)) is true as is_owner,
       exists (select 1 from public.votes v
          where v.goal_id = g.id and v.visitor_hash = $3) as has_voted
     from public.goals g where g.slug = $1 and g.status = 'live'`,
    [slug, who.ownerToken ? hashToken(who.ownerToken) : null, who.visitor],
  );
  if (!g) return null;
  const viewer = g.is_owner ? "owner" : g.has_voted ? "voted" : "new";
  const show = viewer === "voted" || (viewer === "new" && votingClosed);
  return { ...toCard(g), viewer, result: show ? toResult(g.believe_count, g.doubt_count) : null };
}

/** For the share image and link previews, which are public by design. */
export async function getShareGoal(db: Db, slug: string) {
  const [g] = await db.query<GoalRow>(
    `select ${GOAL_COLS} from public.goals g where g.slug = $1 and g.status = 'live'`,
    [slug],
  );
  return g ? { ...toCard(g), result: toResult(g.believe_count, g.doubt_count) } : null;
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

export async function countriesByGoals(db: Db, limit = 20) {
  return db.query<{ country: string; goals: number }>(
    `select country, count(*)::int as goals from public.goals
     where status = 'live' and not is_example
     group by country order by goals desc, country limit $1`,
    [limit],
  );
}
