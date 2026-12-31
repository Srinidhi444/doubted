import type { Metadata } from "next";
import Link from "next/link";
import { Message } from "@/components/message";
import { RankedGoals } from "@/components/ranked-goals";
import { MIN_VOTES_FOR_RESULT } from "@/lib/config";
import { countryName } from "@/lib/countries";
import { getDb } from "@/lib/db";
import { readVisitor } from "@/lib/http";
import { biggestUpsets, countriesByGoals, mostDoubted } from "@/lib/service";

export const metadata: Metadata = { title: "Leaderboard" };
export const dynamic = "force-dynamic";

function Section({
  title, wide = false, children,
}: {
  title: string;
  /** Spans both columns on wide screens. */
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className={`flex flex-col gap-6 ${wide ? "lg:col-span-2" : ""}`}>
      <h2 className="font-serif text-4xl leading-tight sm:text-5xl">{title}</h2>
      {children}
    </section>
  );
}
const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="border-y border-line py-6 leading-relaxed text-muted">{children}</p>
);

export default async function LeaderboardPage() {
  const who = await readVisitor();
  const db = await getDb();
  const [doubted, upsets, countries] = await Promise.all([
    mostDoubted(db, who), biggestUpsets(db, who), countriesByGoals(db),
  ]);
  if (countries.length === 0) {
    return (
      <Message title="Nobody’s on the board yet." action={<Link href="/" className="btn btn-solid">Post your goal</Link>}>
        Your country could be first.
      </Message>
    );
  }
  return (
    <div className="rise flex flex-col gap-20 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-20">
      <h1 className="sr-only">Leaderboard</h1>
      <Section title="Most doubted">
        {doubted.length > 0 ? <RankedGoals goals={doubted} showDone /> : (
          <Empty>No goal has {MIN_VOTES_FOR_RESULT} votes yet. <Link href="/vote" className="link text-ink">Cast one</Link></Empty>
        )}
      </Section>
      <Section title="Biggest upsets">
        {upsets.length > 0 ? <RankedGoals goals={upsets} /> : (
          <Empty>Nobody has proved the doubters wrong yet.</Empty>
        )}
      </Section>
      <Section title="Countries by goals posted" wide>
        <ol className="border-t border-line lg:grid lg:grid-cols-2 lg:gap-x-20">
          {countries.map((c, i) => (
            <li key={c.country} className="flex items-baseline gap-4 border-b border-line py-4">
              <span className="w-7 text-sm tabular-nums text-muted">{i + 1}</span>
              <span className="flex-1 font-serif text-2xl">{countryName(c.country)}</span>
              <span className="tabular-nums">{c.goals.toLocaleString("en")}</span>
            </li>
          ))}
        </ol>
      </Section>
    </div>
  );
}
