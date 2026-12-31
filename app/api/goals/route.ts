import { getDb } from "@/lib/db";
import { ensureVisitor, readJson, rememberOwner, route } from "@/lib/http";
import { createGoal } from "@/lib/service";

export const POST = route(async (req) => {
  const { goal, firstName, country } = await readJson(req);
  const { slug, token } = await createGoal(await getDb(), await ensureVisitor(), {
    goal, firstName, country,
  });
  await rememberOwner(token);
  return { slug };
});
