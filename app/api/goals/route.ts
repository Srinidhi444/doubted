import { getDb } from "@/lib/db";
import { ensureVisitor, readJson, rememberOwner, route } from "@/lib/http";
import { createGoal } from "@/lib/service";

export const POST = route(async (req) => {
  const { goal, firstName, hideName, country } = await readJson(req);
  const { slug, token } = await createGoal(await getDb(), await ensureVisitor(), {
    goal, firstName, hideName, country,
  });
  await rememberOwner(token);
  return { slug };
});
