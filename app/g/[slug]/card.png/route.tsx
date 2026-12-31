import { getDb } from "@/lib/db";
import { getShareGoal } from "@/lib/service";
import { cardFileName, renderShareCard } from "@/lib/share-card";

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const goal = await getShareGoal(await getDb(), (await params).slug);
  if (!goal) return new Response("Not found", { status: 404 });
  const headers: Record<string, string> = { "Cache-Control": "public, max-age=0, s-maxage=60" };
  if (new URL(req.url).searchParams.has("download"))
    headers["Content-Disposition"] = `attachment; filename="${cardFileName(goal.slug)}"`;
  return renderShareCard(goal, headers);
}
