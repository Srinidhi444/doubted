// The product name lives here and nowhere else.
export const APP_NAME = "Doubted";

export const GOAL_YEAR = 2027;
// Must match reveal_at() in supabase/migrations (a test checks this).
export const REVEAL_AT = "2027-12-31T00:00:00Z";
export const REVEAL_LABEL = "31 Dec 2027";

export const GOAL_MIN = 3;
export const GOAL_MAX = 100;
export const NAME_MAX = 30;
export const ANONYMOUS = "Anonymous";
export const PAGE_SIZE = 20;
export const NOTE_MAX = 280;
export const VOTES_TO_UNLOCK = 5;
export const MIN_VOTES_FOR_RESULT = 5;

export function siteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3000";
}
