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

/** Where a goal stands: still open, confirmed as done, or out of time. */
export type Stage = "open" | "done" | "over";

export function shareLine({ doubtPct }: Result, stage: Stage = "open"): string {
  if (stage !== "open") {
    const ending = stage === "done" ? " I did it." : "";
    if (doubtPct === null) return stage === "done" ? "I said I'd do it. I did." : "My 2027 goal.";
    if (doubtPct < 50) return `${100 - doubtPct}% of strangers believed in me.${ending}`;
    return `${doubtPct}% of strangers thought I'd fail.${ending}`;
  }
  if (doubtPct === null) return "Will I actually do it? You decide.";
  if (doubtPct < 50) return `${100 - doubtPct}% of strangers believe in me.`;
  return `${doubtPct}% of strangers think I'll fail. See you on ${REVEAL_LABEL}.`;
}

// Latin, Vietnamese and Cyrillic letters plus common punctuation: what the two
// fonts in assets/ can draw.
const DRAWABLE =
  /^[\x20-\x7e\xa0-\xac\xae-\xff\u0100-\u0113\u0116-\u012b\u012e-\u0137\u0139-\u013e\u0141-\u0148\u014a-\u014d\u0150-\u017e\u0400-\u045f\u1ea0-\u1ef9\u2013\u2014\u2018\u2019\u201c\u201d\u2026\u20ac\u20b9\u20bd]*$/;

/**
 * The goal as the share card can draw it, or null. The image library would
 * download missing fonts mid-request and can't join letters in scripts such as
 * Devanagari or Arabic, so the card leaves those goals out instead of
 * misspelling them. Link previews still show the full goal as text.
 */
export function cardGoal(body: string): string | null {
  const text = body
    .replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u200d\ufe0f\u20e3]/gu, "")
    .replace(/\s+/g, " ").trim();
  return /\p{L}/u.test(text) && DRAWABLE.test(text) ? text : null;
}
