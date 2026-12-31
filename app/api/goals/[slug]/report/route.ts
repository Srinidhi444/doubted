import { getDb } from "@/lib/db";
import { ensureVisitor, route } from "@/lib/http";
import { reportGoal } from "@/lib/service";

type Ctx = { params: Promise<{ slug: string }> };

export const POST = route<Ctx>(async (_req, { params }) => {
  await reportGoal(await getDb(), await ensureVisitor(), (await params).slug);
});
