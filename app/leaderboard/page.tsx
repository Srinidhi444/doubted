import type { Metadata } from "next";
import Link from "next/link";
import { Message } from "@/components/message";
import { countryName } from "@/lib/countries";
import { getDb } from "@/lib/db";
import { countriesByGoals } from "@/lib/service";

export const metadata: Metadata = { title: "Leaderboard" };
export const dynamic = "force-dynamic";

export default async function LeaderboardPage() {
  const countries = await countriesByGoals(await getDb());
  if (countries.length === 0) {
    return (
      <Message title="Nobody’s on the board yet." action={<Link href="/" className="btn btn-solid">Post your goal</Link>}>
        Your country could be first.
      </Message>
    );
  }
  return (
    <div className="rise flex flex-col gap-10">
      <h1 className="font-serif text-5xl leading-tight sm:text-6xl">Countries by goals posted</h1>
      <ol className="border-t border-line">
        {countries.map((c, i) => (
          <li key={c.country} className="flex items-baseline gap-4 border-b border-line py-4">
            <span className="w-7 text-sm tabular-nums text-muted">{i + 1}</span>
            <span className="flex-1 font-serif text-2xl">{countryName(c.country)}</span>
            <span className="tabular-nums">{c.goals.toLocaleString("en")}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
