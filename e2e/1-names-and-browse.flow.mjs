export default async function names({ BASE, sql, newPage, shot, call, assert, step, writeFileSync, SHOTS }) {
  const me = await newPage();
  await me.goto(BASE);
  await me.getByLabel("In 2027, I will").fill("Sing on a real stage");
  await me.getByLabel("Country").selectOption("NZ");
  await me.getByRole("button", { name: "Let strangers decide" }).click();
  await me.getByText("Add your first name or a nickname.").waitFor();
  await me.getByLabel("First name").fill("Zebedee_9");
  const hide = me.getByRole("switch", { name: "Hide my name" });
  assert.equal(await hide.isChecked(), false);
  await me.getByText("Your goal is still public.").waitFor();
  await hide.check();
  await shot(me, "21-landing-hidden-name");
  await me.getByRole("button", { name: "Let strangers decide" }).click();
  await me.waitForURL("**/vote");
  const [{ slug }] = await sql`select slug from goals where country = 'NZ'`;
  await sql`update goals set unlocked_at = now() where slug = ${slug}`;
  for (let i = 0; i < 6; i++) await call(`/api/goals/${slug}/vote`, { believes: i === 0 }); // 83% doubt

  // The queue serves the least-voted goals, so make every other goal busier for now.
  await sql`update goals set believe_count = believe_count + 50 where slug <> ${slug}`;

  // Exactly what a stranger's browser receives: pages, their data, and JSON.
  const received = async () => {
    const out = {};
    for (const path of ["/goals", "/goals?sort=voted", "/goals?country=NZ", `/g/${slug}`, "/leaderboard", "/api/queue"])
      for (const headers of [{}, { RSC: "1" }]) {
        const res = await fetch(BASE + path, { headers });
        assert.equal(res.status, 200, path);
        out[`${path} ${JSON.stringify(headers)}`] = await res.text();
      }
    return out;
  };
  for (const [where, text] of Object.entries(await received())) {
    assert.ok(text.includes("Sing on a real stage"), `goal missing from ${where}`);
    assert.ok(text.includes("Anonymous"), `no Anonymous in ${where}`);
    assert.ok(!text.includes("Zebedee"), `hidden name in ${where}`);
    // The number may be split from its sign in markup, so check each form.
    assert.ok(!/83(<!-- -->)?%|doubtPct\\?":\s*\d|children\\?":\[83,/.test(text), `unvoted percent in ${where}`);
  }
  // The image is the same whatever the hidden name is.
  const card = async () => Buffer.from(await (await fetch(`${BASE}/g/${slug}/card.png`)).arrayBuffer());
  const hidden = await card();
  writeFileSync(`${SHOTS}/22-card-anonymous.png`, hidden);
  await sql`update goals set first_name = 'Somebody' where slug = ${slug}`;
  assert.ok(hidden.equals(await card()), "share image changes with the hidden name");
  await sql`update goals set first_name = 'Zebedee_9' where slug = ${slug}`;
  step("hidden names and unvoted percents are absent from everything sent");

  await me.goto(`${BASE}/me`);
  await me.getByText("Shown as Anonymous.").waitFor();
  await shot(me, "23-manage-name");
  await me.getByRole("switch", { name: "Hide my name" }).uncheck();
  await me.getByText("Shown as Zebedee_9.").waitFor();
  for (const [where, text] of Object.entries(await received()))
    assert.ok(text.includes("Zebedee_9"), `name missing from ${where}`);
  assert.ok(!hidden.equals(await card()));
  await me.reload();
  assert.equal(await me.getByRole("switch", { name: "Hide my name" }).isChecked(), false);
  await sql`update goals set believe_count = believe_count - 50 where slug <> ${slug}`;
  step("the owner can show or hide their name later");

  await sql`insert into goals (slug, body, country, manage_hash, first_name, created_at)
    select 'bulk-goal-' || i, 'Finish project number ' || i, 'IS', 'bulk' || i, 'Bulk', now() - interval '1 day'
    from generate_series(1, 22) i`;
  const guest = await newPage();
  await guest.goto(`${BASE}/goals`);
  await shot(guest, "24-browse");
  await guest.getByRole("link", { name: "Next" }).click();
  await guest.getByText("Page 2").waitFor();
  await guest.getByRole("link", { name: "Most voted" }).click();
  await guest.waitForURL("**/goals?sort=voted");
  await guest.getByLabel("Country").selectOption("NZ");
  await guest.waitForURL("**/goals?sort=voted&country=NZ");
  await guest.getByRole("button", { name: "I doubt it: Sing on a real stage" }).click();
  await guest.getByText("of strangers doubt this").waitFor();
  assert.match(await guest.locator("main").innerText(), /86%/);
  assert.equal(await guest.getByRole("button", { name: /I doubt it/ }).count(), 0);
  await shot(guest, "25-browse-voted");
  await guest.reload();
  await guest.getByText("of strangers doubt this").waitFor();

  // Two quick votes from a brand new visitor must count as the same person.
  const quick = await newPage();
  await quick.goto(`${BASE}/goals?country=IS`);
  await quick.getByRole("button", { name: /^Will do it/ }).nth(0).click();
  await quick.getByRole("button", { name: /^Will do it/ }).nth(1).click();
  await quick.getByText("Strangers are still deciding").nth(1).waitFor();
  const voters = await sql`select count(distinct visitor_hash)::int as people, count(*)::int as votes
    from votes v join goals g on g.id = v.goal_id where g.country = 'IS'`;
  assert.deepEqual({ ...voters[0] }, { people: 1, votes: 2 });
  await quick.goto(`${BASE}/goals?country=FR`);
  await shot(quick, "26-browse-empty");
  const wide = await newPage({ viewport: { width: 1280, height: 860 }, hasTouch: false });
  await wide.goto(`${BASE}/goals`);
  await shot(wide, "27-browse-desktop");
  step("browse, filter, page and vote from the list");
  await sql`delete from goals where country in ('NZ', 'IS')`;
}
