"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ApiError, errorText } from "@/lib/client";
import type { Result } from "@/lib/result";
import type { PublicGoal } from "@/lib/service";
import { Done } from "./done";
import { Byline } from "./goal-byline";
import { ErrorNote } from "./message";
import { ReportButton } from "./report-button";
import { ResultView } from "./result";
import { VoteCard } from "./vote-card";

export function PublicGoalView({ goal }: { goal: PublicGoal }) {
  const router = useRouter();
  const [voted, setVoted] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const result = voted ?? goal.result;

  async function vote(believes: boolean) {
    setError(null);
    try {
      const res = await api<{ result: Result }>(`/api/goals/${goal.slug}/vote`, "POST", { believes });
      setVoted(res.result);
    } catch (e) {
      if (e instanceof ApiError && ["already_voted", "own_goal", "goal_unavailable", "voting_closed"].includes(e.code))
        return router.refresh();
      setError(errorText(e));
      setRound((n) => n + 1);
    }
  }

  if (goal.viewer === "owner") {
    return (
      <div className="rise focus-column my-auto flex flex-col items-start gap-8">
        <p className="text-sm text-muted">This is your goal</p>
        <h1 className="goal text-5xl leading-[1.05] sm:text-6xl">{goal.body}</h1>
        <Link href="/me" className="btn btn-solid">See your result</Link>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="focus-column flex flex-1 flex-col gap-4">
        <p className="text-sm">Will they actually do it? Vote to see what strangers think.</p>
        {error && <ErrorNote>{error}</ErrorNote>}
        <VoteCard key={round} goal={goal} onVote={vote} />
        {!goal.isExample && <ReportButton slug={goal.slug} />}
      </div>
    );
  }

  return (
    <div className="rise my-auto flex flex-col gap-10 lg:grid lg:grid-cols-2 lg:items-center lg:gap-24">
      <div className="flex flex-col gap-3 border-b border-line pb-8 lg:gap-5 lg:border-0 lg:pb-0">
        <Byline goal={goal} />
        {goal.stage === "done" && <Done />}
        <p className="goal text-3xl leading-tight sm:text-4xl lg:text-6xl lg:leading-[1.05]">{goal.body}</p>
      </div>
      <div className="flex flex-col gap-10">
        <ResultView result={result} about="this" stage={goal.stage} />
        {goal.stage === "over" ? (
          <Link href="/reveal" className="btn btn-solid sm:self-start">See who was right</Link>
        ) : (
          <Link href="/" className="btn btn-solid sm:self-start">Post your goal</Link>
        )}
        {!goal.isExample && <ReportButton slug={goal.slug} />}
      </div>
    </div>
  );
}
