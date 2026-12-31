import { getDb } from "@/lib/db";
import { readJson, readVisitor, route } from "@/lib/http";
import { viewConfirmation } from "@/lib/service";

export const POST = route(async (req) => {
  const { token } = await readJson(req);
  return viewConfirmation(await getDb(), await readVisitor(), token);
});
