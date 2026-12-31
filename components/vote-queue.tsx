"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, errorText } from "@/lib/client";
import type { Queue } from "@/lib/service";
import { CopyButton } from "./copy-button";
import { ErrorNote, Message } from "./message";
import { ReportButton } from "./report-button";
import { SaveLink } from "./save-link";
import { VoteCard } from "./vote-card";

const SAVE_FIRST =
  "Before you look, save your private link. It's the only way back to your goal if you change phones or clear your browser.";

function seeResult(manageUrl: string | null) {
  if (!manageUrl) return <Link href="/me" className="btn btn-solid">See your result</Link>;
  return (
    <div className="flex w-full flex-col items-start gap-4">
      <SaveLink url={manageUrl} prominent />
      <Link href="/me" className="link">See your result</Link>
    </div>
  );
}

export function VoteQueue({ manageUrl }: { manageUrl: string | null }) {
  const [queue, setQueue] = useState<Queue | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  // Whether the result was already unlocked when this visit began.
  const wasUnlocked = useRef<boolean | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const next = await api<Queue>("/api/queue");
      wasUnlocked.current ??= next.unlocked;
      setQueue(next);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function vote(believes: boolean) {
    const card = queue!.cards[0]!;
    setError(null);
    try {
      const { unlocked } = await api<{ unlocked: boolean }>(
        `/api/goals/${card.slug}/vote`, "POST", { believes },
      );
      const rest = queue!.cards.slice(1);
      setQueue({ ...queue!, cards: rest, voted: queue!.voted + 1, unlocked });
      if (rest.length === 0 && !unlocked) await load();
    } catch (e) {
      // The goal went away or was voted on in another tab: move on quietly.
      if (e instanceof ApiError && ["goal_unavailable", "already_voted", "own_goal"].includes(e.code))
        return load();
      setError(errorText(e));
      setRound((n) => n + 1); // bring the card back
    }
  }

  if (!queue) {
    if (error) {
      return (
        <Message title="We couldn’t load any goals." action={<button className="btn btn-solid" onClick={load}>Try again</button>}>
          {error}
        </Message>
      );
    }
    return (
      <div role="status" className="wait focus-column flex flex-1 flex-col gap-5">
        <span className="sr-only">Loading goals</span>
        <div className="h-5 w-40 rounded-sm bg-line" />
        <div className="min-h-72 flex-1 rounded-lg border border-line bg-white sm:max-h-96" />
        <div className="grid grid-cols-2 gap-3">
          <div className="h-14 rounded-md bg-line" />
          <div className="h-14 rounded-md bg-line" />
        </div>
      </div>
    );
  }

  if (queue.hasGoal && queue.unlocked && !wasUnlocked.current) {
    return (
      <Message title="Your result is unlocked." action={seeResult(manageUrl)}>
        {manageUrl ? SAVE_FIRST : "You've done your part."}
      </Message>
    );
  }
  const card = queue.cards[0];
  if (!card) {
    return (
      <Message
        title="You’re all caught up."
        action={queue.hasGoal ? seeResult(manageUrl) : <Link href="/" className="btn btn-solid">Post your goal</Link>}
      >
        <p>There are no more goals to vote on right now. New ones appear as people post them.</p>
        {queue.hasGoal && manageUrl && <p className="mt-4">{SAVE_FIRST}</p>}
      </Message>
    );
  }

  const counting = queue.hasGoal && !queue.unlocked;
  return (
    <div className="focus-column flex flex-1 flex-col gap-4">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 text-sm">
        <p aria-live="polite">
          {counting
            ? `Vote ${queue.voted + 1} of ${queue.needed} to unlock your result`
            : "Will they actually do it?"}
        </p>
        {manageUrl && <CopyButton text={manageUrl} label="Save your private link" className="link text-muted" />}
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      <VoteCard key={`${card.slug}-${round}`} goal={card} onVote={vote} />
      {!card.isExample && <ReportButton key={card.slug} slug={card.slug} onReported={load} />}
    </div>
  );
}
