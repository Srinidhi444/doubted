# Doubted

Post one 2027 goal. Strangers vote on whether you'll actually do it. On 31 Dec 2027, everyone finds out who was right.

Next.js (App Router), TypeScript, Tailwind CSS and Supabase Postgres. The name is `APP_NAME` in `lib/config.ts`.

## Run it locally

```
npm install
npm run dev
```

No database setup is needed. Without `DATABASE_URL`, development uses an embedded Postgres in `.data/` with the real migrations and the example goals.

## Deploy

1. **Create a Supabase project.** In the SQL editor, run each file in `supabase/migrations/` in name order (or `npx supabase link` then `npx supabase db push`).
2. **Optional:** run `supabase/seed.sql` to add goals labelled "Example", so the first visitors have something to vote on.
3. **Import the repo in Vercel** and set these for Production and Preview (see `.env.example`):
   - `DATABASE_URL`: Supabase > Connect > Transaction pooler, port 6543. Percent-encode special characters in the password.
   - `IP_HASH_SECRET`: the output of `openssl rand -hex 32`.
   - `NEXT_PUBLIC_SITE_URL`: the public address, for example `https://doubted.app`.
4. **Deploy**, then post a goal and paste its link into a WhatsApp chat to check the preview card.

Or let Vercel create the database: `npx vercel integration add supabase -e production --no-env-pull`. That sets `POSTGRES_URL`, which the app uses when `DATABASE_URL` is missing. Then create the tables with `npx vercel env run -e production -- node scripts/migrate.mjs`.

Functions run in Virginia (`iad1` in `vercel.json`). Keep that next to the Supabase region, because each page makes a few database round trips.

## Review reported goals

Three separate reports hide a goal. In the Supabase SQL editor:

```sql
select slug, body from goals where status = 'hidden';
select review_goal('the-slug', true);   -- restore it; it takes 3 new reports to hide again
select review_goal('the-slug', false);  -- delete it
```

## Tests

```
npm test             # rules and text filter, on embedded Postgres
npm run typecheck
npm run build && E2E_DATABASE_URL=postgres://... npm run e2e
```

`npm run e2e` drives the build in your installed Chrome at 360px. It needs a Postgres server where it can create and drop its own temporary database, so don't point it at production. Set `TEST_DATABASE_URL` to run `npm test` on that server too, which exercises real concurrency.

## How the rules hold

- **Access:** the browser only talks to this app's routes. Every table has row-level security on, no policies, and no grants to Supabase's API roles.
- **One vote each:** the primary key on `votes` is (goal, visitor). A trigger rejects votes on your own goal. A visitor is a random httpOnly cookie, so someone who clears cookies counts as new. Rate limits per network slow that down, but without accounts nothing fully prevents it.
- **Reports** count once per browser and once per network, so one person can't hide a goal alone.
- **Private links** carry their secret after the `#`, which browsers don't send to servers. Only the hash is stored.
- **IP addresses** are only stored as keyed hashes, for rate limits and reports.
- **Unlocking** counts votes cast after posting. Example goals count toward it but appear only when real goals run out, and never in statistics.
- **Done** means someone the owner trusts opened a single-use link and confirmed it. The database refuses answers from any browser that owns the goal, but an owner could still open the link in a fresh browser. Voting on a goal stops once it's done.
- **Statistics:** "Most doubted" and "Biggest upsets" need at least 5 votes, and an upset needs most voters to have doubted it. At the reveal, a vote was right if it backed a confirmed goal or doubted any other. Late confirmations still count, so those numbers can move after 31 Dec 2027.
- **The reveal date** is `reveal_at()` in the database and `REVEAL_AT` in `lib/config.ts`. Change both together; a test checks they match.
- **The share card** prints goals in Latin, Vietnamese and Cyrillic letters. Its image library can't shape scripts such as Devanagari or Arabic correctly, so those cards say "My goal for 2027" and the link preview's text carries the goal.
- **Hidden names** are replaced with "Anonymous" in one function, `toCard` in `lib/service.ts`, before a goal reaches any page, image or response. Only the owner's own page reads the real name.
- **Percents:** lists leave a goal's percent out of the response until that visitor has voted on it or voting has closed. The share image is the exception: showing the percent is its purpose, and it's the same file for everyone.
- **The text filter** (`lib/moderation.ts`) is a word and pattern list, strongest in English. The report button covers the rest.
