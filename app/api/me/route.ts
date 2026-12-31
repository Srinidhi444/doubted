import { getDb } from "@/lib/db";
import { forgetOwner, readVisitor, route } from "@/lib/http";
import { deleteOwnGoal } from "@/lib/service";

export const DELETE = route(async () => {
  await deleteOwnGoal(await getDb(), await readVisitor());
  await forgetOwner();
});
