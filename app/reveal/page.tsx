import type { Metadata } from "next";
import Link from "next/link";
import { BigPercent } from "@/components/big-percent";
import { Countdown } from "@/components/countdown";
import { Message } from "@/components/message";
import { RankedGoals } from "@/components/ranked-goals";
import { REVEAL_AT, REVEAL_LABEL } from "@/lib/config";
import { getDb } from "@/lib/db";
import { readVisitor } from "@/lib/http";
import { biggestUpsets, isRevealed, revealStats } from "@/lib/service";

export const metadata: Metadata = { title: "The reveal" };
export const dynamic = "force-dynamic";

export default async function RevealPage() {
  const db = await getDb();
  if (!(await isRevealed(db))) {
    return (
      <div className="rise my-auto flex flex-col items-start gap-10 lg:mx-auto lg:w-full lg:max-w-3xl lg:gap-12">
        <h1 className="font-serif text-5xl leading-[1.05] sm:text-6xl lg:text-7xl">Then we find out who was right.</h1>
        <Countdown until={REVEAL_AT} serverNow={Date.now()} />
        <p className="text-muted">{REVEAL_LABEL}, 00:00 UTC</p>
        <Link href="/vote" className="btn btn-solid">Vote while you can</Link>
      </div>
    );
  }
  const [stats, upsets] = await Promise.all([revealStats(db), biggestUpsets(db, await readVisitor())]);
  if (stats.goals === 0) return <Message title="No goals were posted this year." />;
  const n = (x: number) => x.toLocaleString("en");
  return (
    <div className="rise flex flex-col gap-16 lg:grid lg:grid-cols-2 lg:items-start lg:gap-20">
      <h1 className="font-serif text-5xl leading-[1.05] sm:text-6xl lg:col-span-2 lg:text-8xl">
        {n(stats.finished)} of {n(stats.goals)} {stats.goals === 1 ? "goal" : "goals"} finished
      </h1>
      {stats.rightPct !== null && (
        <section className="flex flex-col gap-5">
          <BigPercent value={stats.rightPct} />
          <div>
            <h2 className="font-serif text-3xl sm:text-4xl">of votes were right</h2>
            <p className="mt-2 text-muted">
              {n(stats.votes)} {stats.votes === 1 ? "vote" : "votes"}. A goal counts as finished once someone
              its owner trusts has confirmed it.
            </p>
          </div>
        </section>
      )}
      <section className="flex flex-col gap-6">
        <h2 className="font-serif text-4xl sm:text-5xl">Biggest upsets</h2>
        {upsets.length > 0 ? <RankedGoals goals={upsets} /> : (
          <p className="border-y border-line py-6 text-muted">No doubted goal was finished. The doubters win this one.</p>
        )}
      </section>
    </div>
  );
}
