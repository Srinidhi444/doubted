export default async function finish({ BASE, sql, newPage, shot, desktop, call, postGoal, assert, step, writeFileSync, SHOTS }) {
  const me = await newPage();
  await postGoal(me, "Cycle from Pune to Goa");
  const [{ slug }] = await sql`select slug from goals where body like 'Cycle%'`;
  await sql`update goals set unlocked_at = now() where slug = ${slug}`;
  for (let i = 0; i < 6; i++) assert.equal((await call(`/api/goals/${slug}/vote`, { believes: i === 0 })).status, 200);
  const [other] = await sql`select slug from goals where body = 'Write a novel'`;
  for (let i = 0; i < 5; i++) assert.equal((await call(`/api/goals/${other.slug}/vote`, { believes: i < 2 })).status, 200);

  await me.goto(`${BASE}/me`);
  await me.getByRole("button", { name: "I did it" }).click();
  await me.getByLabel("Proof note").fill("Took nine days. Photos in the link.");
  await me.getByLabel("Proof link").fill("javascript:alert(1)");
  await me.getByRole("button", { name: "Create link" }).click();
  await me.getByText("Use a full link that starts with https://").waitFor();
  await shot(me, "30-ask");
  await me.getByLabel("Proof link").fill("https://photos.example.com/ride");
  await me.getByRole("button", { name: "Create link" }).click();
  await me.getByRole("button", { name: "Copy confirmation link" }).click();
  const link = await me.evaluate(() => navigator.clipboard.readText());
  await me.goto(link);
  await me.getByRole("button", { name: "Yes, done" }).click();
  await me.getByText("You can't confirm your own goal").waitFor();

  const friend = await newPage();
  await friend.goto(link);
  await friend.getByText("Took nine days").waitFor();
  assert.equal(await friend.getByRole("link", { name: "See the proof" }).getAttribute("href"), "https://photos.example.com/ride");
  await shot(friend, "31-confirm");
  await friend.getByRole("button", { name: "Yes, done" }).click();
  await friend.getByText("It’s official. Done.").waitFor();
  await friend.reload();
  await friend.getByText("This link has already been used.").waitFor();
  await me.goto(`${BASE}/me`);
  await me.getByText("Done", { exact: true }).waitFor();
  await me.waitForTimeout(1200);
  await shot(me, "32-result-done");
  writeFileSync(`${SHOTS}/33-card-done.png`, Buffer.from(await (await fetch(`${BASE}/g/${slug}/card.png?v=done`)).arrayBuffer()));
  step("someone trusted confirms the goal, once");

  const long = "Walk every single street in my home city, photograph the doors, and print a book for my grandma";
  assert.ok(long.length > 90 && long.length <= 100);
  for (const [label, body] of [["38-card-long", long], ["39-card-hindi", "हर सुबह दौड़ना और योग करना"], ["40-card-cyrillic", "Прочитать 50 книг за год 📚"]]) {
    const [g] = await sql`insert into goals (slug, body, country, manage_hash, doubt_count, status)
      values (${"test" + label}, ${body}, 'IN', ${label}, 9, 'live') returning slug`;
    // Fast means it didn't wait for a font or emoji download.
    const res = await fetch(`${BASE}/g/${g.slug}/card.png`, { signal: AbortSignal.timeout(3000) });
    assert.equal(res.status, 200);
    writeFileSync(`${SHOTS}/${label}.png`, Buffer.from(await res.arrayBuffer()));
    await sql`delete from goals where slug = ${g.slug}`;
  }

  const visitor = await newPage();
  await visitor.goto(`${BASE}/leaderboard`);
  await visitor.getByRole("heading", { name: "Biggest upsets" }).waitFor();
  assert.equal(await visitor.getByText("Cycle from Pune to Goa").count(), 2);
  await shot(visitor, "34-leaderboard");
  await visitor.goto(`${BASE}/reveal`);
  await visitor.getByRole("timer").waitFor();
  await shot(visitor, "35-countdown");
  for (const [path, label] of [["/", "landing"], ["/vote", "vote"], ["/goals", "goals"], ["/leaderboard", "leaderboard"], ["/reveal", "countdown"], [`/g/${other.slug}`, "goal-before"], [`/g/${slug}`, "goal-after"]])
    await desktop(visitor, path, label);
  await desktop(me, "/me", "result");
  step("leaderboards, countdown and desktop layouts");

  await sql.unsafe(`create or replace function public.reveal_at() returns timestamptz
    language sql stable set search_path = '' as $$ select now() $$`);
  await visitor.goto(`${BASE}/reveal`);
  await visitor.getByText("1 of 6 goals finished").waitFor();
  await visitor.getByText("of votes were right").waitFor();
  await visitor.waitForTimeout(1200);
  await shot(visitor, "36-reveal");
  await desktop(visitor, "/reveal", "reveal");
  await visitor.goto(BASE);
  await visitor.getByText("The votes are in.").waitFor();
  await visitor.goto(`${BASE}/g/${other.slug}`);
  await visitor.getByText("of strangers doubted this").waitFor();
  await visitor.waitForTimeout(1200);
  await visitor.getByRole("link", { name: "See who was right" }).waitFor();
  await shot(visitor, "37-public-over");
  assert.equal((await call("/api/goals", { goal: "Too late", firstName: "Ravi", country: "IN" })).status, 410);
  step("the reveal, after the date passes");
}
