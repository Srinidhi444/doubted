import { getDb } from "@/lib/db";
import { ensureVisitor, readJson, route } from "@/lib/http";
import { castVote, getOwnGoal, getPublicGoal } from "@/lib/service";

type Ctx = { params: Promise<{ slug: string }> };

export const POST = route<Ctx>(async (req, { params }) => {
  const { slug } = await params;
  const { believes } = await readJson(req);
  const [db, who] = [await getDb(), await ensureVisitor()];
  await castVote(db, who, slug, believes);
  const [goal, own] = await Promise.all([getPublicGoal(db, who, slug), getOwnGoal(db, who)]);
  return { result: goal?.result ?? null, unlocked: own?.unlocked ?? false };
});
