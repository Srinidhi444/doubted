"use client";
import { useEffect, useRef, useState } from "react";
import type { Card } from "@/lib/service";
import { Byline } from "./goal-byline";

const SWIPE = 90;
const EXIT_MS = 260;

/**
 * One goal and two choices. Tap a button, swipe the card, or press an arrow
 * key: left is "I doubt it", right is "Will do it".
 */
export function VoteCard({
  goal, onVote, disabled = false,
}: {
  goal: Card;
  /** Called once the card has left the screen. */
  onVote: (believes: boolean) => void;
  disabled?: boolean;
}) {
  const [dx, setDx] = useState(0);
  const [leaving, setLeaving] = useState<boolean | null>(null);
  const start = useRef<{ x: number; id: number } | null>(null);
  const locked = disabled || leaving !== null;

  function vote(believes: boolean) {
    if (locked) return;
    start.current = null;
    setLeaving(believes);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(() => onVote(believes), still ? 0 : EXIT_MS);
  }

  const voteRef = useRef(vote);
  useEffect(() => {
    voteRef.current = vote;
  });
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if ((e.target as HTMLElement).closest("input, textarea, select")) return;
      if (e.key === "ArrowRight") voteRef.current(true);
      else if (e.key === "ArrowLeft") voteRef.current(false);
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const x = leaving === null ? `${dx}px` : leaving ? "110vw" : "-110vw";
  const tilt = leaving === null ? dx / 40 : leaving ? 5 : -5;
  const leaning = dx > SWIPE ? true : dx < -SWIPE ? false : null;

  return (
    <div className="flex flex-1 flex-col gap-5">
      <article
        className="flex min-h-72 flex-1 touch-pan-y select-none flex-col justify-between gap-8 rounded-lg border border-line bg-white p-6 sm:max-h-96 sm:p-9 lg:min-h-96"
        style={{
          transform: `translateX(${x}) rotate(${tilt}deg)`,
          transition: start.current ? "none" : `transform ${EXIT_MS}ms ease-in`,
        }}
        onPointerDown={(e) => {
          if (locked || !e.isPrimary || e.button !== 0) return;
          start.current = { x: e.clientX, id: e.pointerId };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (start.current?.id === e.pointerId) setDx(e.clientX - start.current.x);
        }}
        onPointerUp={(e) => {
          if (start.current?.id !== e.pointerId) return;
          const moved = e.clientX - start.current.x;
          start.current = null;
          if (Math.abs(moved) > SWIPE) vote(moved > 0);
          else setDx(0);
        }}
        onPointerCancel={() => {
          start.current = null;
          setDx(0);
        }}
      >
        <Byline goal={goal} />
        <h1 className="goal my-auto text-4xl leading-[1.1] sm:text-5xl">{goal.body}</h1>
        <p aria-hidden className="min-h-5 text-sm font-medium">
          {leaning === null ? "" : leaning ? "Will do it" : "I doubt it"}
        </p>
      </article>
      <div className="grid grid-cols-2 gap-3">
        <button className="btn" disabled={locked} onClick={() => vote(false)}>I doubt it</button>
        <button className="btn" disabled={locked} onClick={() => vote(true)}>Will do it</button>
      </div>
      <p className="hidden text-center text-sm text-muted sm:block [@media(hover:none)]:hidden">
        Or use the left and right arrow keys
      </p>
    </div>
  );
}
