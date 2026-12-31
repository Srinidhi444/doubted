import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { PublicGoalView } from "@/components/public-goal";
import { getDb } from "@/lib/db";
import { readVisitor } from "@/lib/http";
import { getPublicGoal } from "@/lib/service";

type Props = { params: Promise<{ slug: string }> };

const load = cache(async (slug: string) => {
  const who = await readVisitor();
  return getPublicGoal(await getDb(), who, slug);
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const goal = await load(slug);
  if (!goal) return { title: "Goal not found", robots: { index: false } };
  const title = `“${goal.body}”`;
  const byline = `${goal.name}, ${goal.country}.`;
  const question = goal.stage === "open" ? "Will they actually do it? You decide." : "See what strangers thought.";
  const description = `${byline} ${question}`;
  // The version changes every ten minutes so link previews pick up new votes.
  const image = {
    url: `/g/${slug}/card.png?v=${Math.floor(Date.now() / 600_000)}`,
    width: 1200, height: 630, alt: `${title} ${byline} ${question}`,
  };
  return {
    title, description,
    robots: { index: false }, // so deleted goals don't linger in search results
    openGraph: { title, description, url: `/g/${slug}`, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function GoalPage({ params }: Props) {
  const goal = await load((await params).slug);
  if (!goal) notFound();
  return <PublicGoalView goal={goal} />;
}
