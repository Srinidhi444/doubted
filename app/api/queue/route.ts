import { getDb } from "@/lib/db";
import { ensureVisitor, route } from "@/lib/http";
import { getQueue } from "@/lib/service";

export const GET = route(async () => getQueue(await getDb(), await ensureVisitor()));
