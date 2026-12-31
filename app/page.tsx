import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { GoalForm } from "@/components/goal-form";
import { Message } from "@/components/message";
import { REVEAL_LABEL } from "@/lib/config";
import { COUNTRIES, isCountry } from "@/lib/countries";
import { getDb } from "@/lib/db";
import { readVisitor } from "@/lib/http";
import { getOwnGoal, isRevealed } from "@/lib/service";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default async function Home() {
  const who = await readVisitor();
  const db = await getDb();
  const own = await getOwnGoal(db, who);
  if (own) {
    return (
      <Message
        title="Your goal is out there."
        action={
          <Link href={own.unlocked ? "/me" : "/vote"} className="btn btn-solid">
            {own.unlocked ? "See what strangers think" : "Vote to unlock your result"}
          </Link>
        }
      >
        <p className="goal text-2xl leading-snug text-ink">{own.body}</p>
      </Message>
    );
  }
  if (await isRevealed(db)) {
    return (
      <Message title="The votes are in." action={<Link href="/reveal" className="btn btn-solid">See who was right</Link>}>
        Posting closed on {REVEAL_LABEL}.
      </Message>
    );
  }
  const guess = (await headers()).get("x-vercel-ip-country");
  return (
    <div className="rise my-auto flex flex-col gap-10 lg:grid lg:grid-cols-[1.1fr_1fr] lg:items-center lg:gap-24">
      <div className="flex flex-col gap-4 lg:gap-8">
        <h1 className="font-serif text-[2.75rem] leading-[1.05] sm:text-6xl lg:text-[5.25rem] lg:leading-none">
          One goal for 2027. Will you actually do it?
        </h1>
        <p className="max-w-md leading-relaxed text-muted lg:text-lg lg:leading-relaxed">
          Post it. Strangers vote on whether you will. On {REVEAL_LABEL}, everyone finds out who was right.
        </p>
      </div>
      <GoalForm countries={COUNTRIES} defaultCountry={isCountry(guess) ? guess : ""} />
    </div>
  );
}
