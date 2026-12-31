import type { Metadata } from "next";
import { VoteQueue } from "@/components/vote-queue";
import { siteUrl } from "@/lib/config";
import { getDb } from "@/lib/db";
import { getQueue } from "@/lib/service";
import { readVisitor } from "@/lib/http";

export const metadata: Metadata = { title: "Vote", robots: { index: false } };

export default async function VotePage() {
  const who = await readVisitor();
  const { ownerToken } = who;
  // Sent with the page to save a round trip. If it fails, the browser asks again.
  const initial = await getDb().then((db) => getQueue(db, who)).catch((error) => {
    console.error(error);
    return null;
  });
  return <VoteQueue initial={initial} manageUrl={ownerToken ? `${siteUrl()}/manage#${ownerToken}` : null} />;
}
