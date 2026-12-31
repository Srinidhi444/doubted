import type { Metadata } from "next";
import { VoteQueue } from "@/components/vote-queue";
import { siteUrl } from "@/lib/config";
import { readVisitor } from "@/lib/http";

export const metadata: Metadata = { title: "Vote", robots: { index: false } };

export default async function VotePage() {
  const { ownerToken } = await readVisitor();
  return <VoteQueue manageUrl={ownerToken ? `${siteUrl()}/manage#${ownerToken}` : null} />;
}
