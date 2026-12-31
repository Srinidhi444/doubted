"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { api, ApiError, errorText } from "@/lib/client";
import type { Result } from "@/lib/result";
import type { BrowseGoal } from "@/lib/service";
import { Done } from "./done";
import { Byline } from "./goal-byline";
import { ErrorNote } from "./message";

type Vote = (slug: string, believes: boolean) => Promise<Result>;

export function BrowseList({ goals }: { goals: BrowseGoal[] }) {
  // One at a time: a new visitor's first vote sets the cookie the rest rely on.
  const last = useRef<Promise<unknown>>(Promise.resolve());
  const vote: Vote = (slug, believes) => {
    const next = last.current.then(async () => {
      const res = await api<{ result: Result }>(`/api/goals/${slug}/vote`, "POST", { believes });
      return res.result;
    });
    last.current = next.catch(() => {});
    return next;
  };
  return (
    <ul className="border-t border-line lg:grid lg:grid-cols-2 lg:gap-x-20">
      {goals.map((g) => <Item key={g.slug} goal={g} vote={vote} />)}
    </ul>
  );
}

function Item({ goal, vote }: { goal: BrowseGoal; vote: Vote }) {
  const router = useRouter();
  const [voted, setVoted] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const result = voted ?? goal.result;
  const total = result?.total ?? goal.votes;
  const canVote = goal.viewer === "new" && goal.stage === "open" && !voted;

  async function cast(believes: boolean) {
    setBusy(true);
    setError(null);
    try {
      setVoted(await vote(goal.slug, believes));
    } catch (e) {
      if (e instanceof ApiError && ["already_voted", "own_goal", "goal_unavailable", "voting_closed"].includes(e.code))
        router.refresh();
      setError(errorText(e));
    }
    setBusy(false);
  }

  return (
    <li className="flex flex-col gap-4 border-b border-line py-7">
      <Byline goal={goal} />
      <h2 className="goal text-3xl leading-tight">
        <Link href={`/g/${goal.slug}`} prefetch={false} className="underline decoration-transparent underline-offset-4 hover:decoration-line">
          {goal.body}
        </Link>
      </h2>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm text-muted" aria-live="polite">
        {goal.stage === "done" && <Done />}
        {result && result.doubtPct !== null && (
          <span className="text-base text-ink">
            <span className="mr-2 font-serif text-4xl text-accent tabular-nums">{result.doubtPct}%</span>
            of strangers {goal.stage === "open" ? "doubt" : "doubted"} this
          </span>
        )}
        {result && result.doubtPct === null && goal.stage === "open" && (
          <span className="text-base text-ink">Strangers are still deciding</span>
        )}
        <span>{total.toLocaleString("en")} {total === 1 ? "vote" : "votes"}</span>
        {goal.viewer === "owner" && <Link href="/me" className="link text-ink">This is your goal</Link>}
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      {canVote && (
        <div className="grid grid-cols-2 gap-3 sm:max-w-sm lg:mt-auto">
          <button className="btn" disabled={busy} aria-label={`I doubt it: ${goal.body}`} onClick={() => cast(false)}>I doubt it</button>
          <button className="btn" disabled={busy} aria-label={`Will do it: ${goal.body}`} onClick={() => cast(true)}>Will do it</button>
        </div>
      )}
    </li>
  );
}
