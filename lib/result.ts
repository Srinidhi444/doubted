import { MIN_VOTES_FOR_RESULT, REVEAL_LABEL } from "./config";

export type Result = { total: number; doubtPct: number | null };

/** The percent stays null until enough people have voted. */
export function toResult(believe: number, doubt: number): Result {
  const total = believe + doubt;
  return { total, doubtPct: total < MIN_VOTES_FOR_RESULT ? null : percent(doubt, total) };
}

/** Rounded, but only says 0 or 100 when the vote really was unanimous. */
export function percent(part: number, total: number): number {
  if (total === 0 || part === 0) return 0;
  if (part === total) return 100;
  const rounded = Math.min(99, Math.max(1, Math.round((part / total) * 100)));
  // 50 is kept for an exact tie, so the wording always follows the majority.
  if (rounded === 50 && part * 2 !== total) return part * 2 > total ? 51 : 49;
  return rounded;
}

export function shareLine({ doubtPct }: Result): string {
  if (doubtPct === null) return "Will I actually do it? You decide.";
  if (doubtPct < 50) return `${100 - doubtPct}% of strangers believe in me.`;
  return `${doubtPct}% of strangers think I'll fail. See you on ${REVEAL_LABEL}.`;
}
