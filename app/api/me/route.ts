import { getDb } from "@/lib/db";
import { forgetOwner, readJson, readVisitor, route } from "@/lib/http";
import { deleteOwnGoal, setHideName } from "@/lib/service";

export const PATCH = route(async (req) => {
  const { hideName } = await readJson(req);
  await setHideName(await getDb(), await readVisitor(), hideName);
});

export const DELETE = route(async () => {
  await deleteOwnGoal(await getDb(), await readVisitor());
  await forgetOwner();
});
