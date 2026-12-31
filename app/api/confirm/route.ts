import { getDb } from "@/lib/db";
import { ensureVisitor, readJson, route } from "@/lib/http";
import { answerConfirmation } from "@/lib/service";

export const POST = route(async (req) => {
  const { token, confirmed } = await readJson(req);
  await answerConfirmation(await getDb(), await ensureVisitor(), token, confirmed);
});
