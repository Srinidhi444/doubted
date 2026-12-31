import { getDb } from "@/lib/db";
import { readJson, readVisitor, route } from "@/lib/http";
import { requestConfirmation } from "@/lib/service";

export const POST = route(async (req) => {
  const { note, url } = await readJson(req);
  const token = await requestConfirmation(await getDb(), await readVisitor(), { note, url });
  return { path: `/confirm#${token}` };
});
