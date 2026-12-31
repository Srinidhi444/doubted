import { getDb } from "@/lib/db";
import { ensureVisitor, readJson, rememberOwner, route } from "@/lib/http";
import { claimGoal } from "@/lib/service";

export const POST = route(async (req) => {
  const { token } = await readJson(req);
  await claimGoal(await getDb(), await ensureVisitor(), token);
  await rememberOwner(token as string);
});
