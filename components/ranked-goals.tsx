import Link from "next/link";
import type { RankedGoal } from "@/lib/service";
import { Byline } from "./goal-byline";
import { Done } from "./done";

export function RankedGoals({ goals, showDone = false }: { goals: RankedGoal[]; showDone?: boolean }) {
  return (
    <ol className="border-t border-line">
      {goals.map((g) => (
        <li key={g.slug} className="border-b border-line">
          <Link href={`/g/${g.slug}`} prefetch={false} className="group flex items-start gap-5 py-5">
            {g.doubtPct === null ? (
              <span className="w-20 shrink-0 pt-1 text-sm leading-snug text-muted underline decoration-line underline-offset-4 sm:w-24">
                Vote to see
              </span>
            ) : (
              <span className="w-20 shrink-0 font-serif text-4xl leading-none text-accent tabular-nums sm:w-24 sm:text-5xl">
                {g.doubtPct}%
              </span>
            )}
            <span className="flex min-w-0 flex-1 flex-col gap-2">
              <span className="goal text-2xl leading-tight underline decoration-transparent underline-offset-4 group-hover:decoration-line">
                {g.body}
              </span>
              <Byline goal={g} />
              <span className="flex items-center gap-4 text-sm text-muted">
                {g.total.toLocaleString("en")} votes {showDone && g.done && <Done />}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
