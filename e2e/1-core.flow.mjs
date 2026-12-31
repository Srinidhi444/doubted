export default async function core({ BASE, sql, newPage, shot, call, postGoal, assert, step, writeFileSync, SHOTS }) {
  const empty = await newPage();
  await empty.goto(`${BASE}/leaderboard`);
  await shot(empty, "01-leaderboard-empty");
  assert.equal((await empty.goto(`${BASE}/g/doesnotexist`)).status(), 404);
  await shot(empty, "02-not-found");
  await empty.goto(BASE);
  for (const tag of ['meta[property="og:image"]', 'meta[name="twitter:image"]']) {
    const image = new URL(await empty.locator(tag).first().getAttribute("content"));
    assert.equal((await fetch(BASE + image.pathname + image.search)).headers.get("content-type"), "image/png");
  }
  const early = [];
  empty.on("request", (r) => { if (r.url().includes("_rsc=")) early.push(new URL(r.url()).pathname); });
  await empty.goto(BASE, { waitUntil: "networkidle" });
  assert.deepEqual(early.filter((path) => path !== "/vote"), [], "menu pages load only when reached for");
  const goalsLoad = empty.waitForRequest((r) => new URL(r.url()).pathname === "/goals");
  await empty.getByRole("link", { name: "Goals", exact: true }).hover();
  await goalsLoad;
  step("empty leaderboard, 404 and homepage preview image");

  const goals = ["Run a marathon", "Write a novel", "Learn to swim", "Call my grandmother every Sunday", "Open a small bakery", "Finish my degree"];
  for (const [i, goal] of goals.entries()) {
    const res = await call("/api/goals", { goal, firstName: "Ravi", country: ["IN", "IN", "BR", "TR", "CI", "US"][i] });
    assert.equal(res.status, 200);
    for (const c of res.cookies) assert.match(c, /HttpOnly/i), assert.match(c, /Secure/i), assert.match(c, /SameSite=lax/i);
  }
  assert.equal((await fetch(`${BASE}/api/goals`, { method: "POST", body: "{}", headers: { origin: "https://evil.example" } })).status, 403);
  step("cookies are httpOnly and secure, cross-site posts are blocked");

  const me = await newPage();
  await me.goto(BASE);
  await shot(me, "03-landing");
  await me.getByRole("button", { name: "Let strangers decide" }).click();
  await me.getByText("Write a goal first.").waitFor();
  await me.getByLabel("In 2027, I will").fill("Visit www.spam.com");
  await me.getByLabel("First name").fill("Asha");
  await me.getByLabel("Country").selectOption("IN");
  await me.keyboard.press("Tab");
  await me.getByRole("button", { name: "Let strangers decide" }).click();
  await me.getByText("Please remove the link").waitFor();
  await shot(me, "04-landing-error");
  await postGoal(me, "Swim across the Bosphorus without stopping once");
  await me.getByText("Vote 1 of 5 to unlock your result").waitFor();
  await shot(me, "05-vote");
  step("post a goal");

  await me.goto(`${BASE}/me`);
  await me.waitForURL("**/vote");
  await me.getByRole("button", { name: "Will do it" }).click();
  await me.getByText("Vote 2 of 5").waitFor();
  await me.keyboard.press("ArrowLeft");
  await me.getByText("Vote 3 of 5").waitFor();
  const swipe = async (dx) => {
    const box = await me.locator("article").boundingBox();
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await me.mouse.move(x, y);
    await me.mouse.down();
    await me.mouse.move(x + dx, y, { steps: 6 });
    if (Math.abs(dx) > 90) await shot(me, `06-vote-swipe-${dx > 0 ? "right" : "left"}`);
    await me.mouse.up();
  };
  await swipe(30); // too short: nothing happens
  await me.waitForTimeout(500);
  await me.getByText("Vote 3 of 5").waitFor();
  await swipe(130);
  await me.getByText("Vote 4 of 5").waitFor();
  await swipe(-130);
  await me.getByText("Vote 5 of 5").waitFor();
  await me.getByRole("button", { name: "I doubt it" }).click();
  await me.getByText("Your result is unlocked.").waitFor();
  const wa = new URL(await me.getByRole("link", { name: "Send to myself on WhatsApp" }).getAttribute("href"));
  await me.getByRole("button", { name: "Copy private link" }).click();
  const saved = await me.evaluate(() => navigator.clipboard.readText());
  assert.match(saved, new RegExp(`^${BASE}/manage#[\\w-]{32}$`));
  assert.ok(wa.searchParams.get("text").endsWith(saved));
  await shot(me, "07-unlocked");
  const tally = await sql`select count(*) filter (where believes)::int as yes, count(*)::int as n from votes`;
  assert.deepEqual({ ...tally[0] }, { yes: 2, n: 5 });
  step("vote by tap, keyboard and swipe, then unlock");

  await me.getByRole("link", { name: "See your result" }).click();
  await me.getByText("Strangers are still deciding").waitFor();
  await shot(me, "08-result-deciding");
  const [{ slug }] = await sql`select slug from goals where body like 'Swim%'`;
  const card = async (label) => {
    const res = await fetch(`${BASE}/g/${slug}/card.png?v=${label}`);
    assert.equal(res.headers.get("content-type"), "image/png");
    const png = Buffer.from(await res.arrayBuffer());
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
    writeFileSync(`${SHOTS}/${label}.png`, png);
  };
  await card("09-card-undecided");

  const visitor = await newPage();
  await visitor.goto(`${BASE}/g/${slug}`);
  await visitor.getByText("Vote to see what strangers think").waitFor();
  await shot(visitor, "10-public-before");
  for (let i = 0; i < 5; i++) assert.equal((await call(`/api/goals/${slug}/vote`, { believes: i === 0 })).status, 200);
  await visitor.reload();
  assert.ok(!/80%|83%/.test(await visitor.locator("main").innerText()));
  await visitor.getByRole("button", { name: "I doubt it" }).click();
  await visitor.getByText("of strangers doubt this").waitFor();
  await visitor.waitForTimeout(1200);
  assert.match(await visitor.locator("main").innerText(), /83%/);
  await shot(visitor, "11-public-after");
  await visitor.getByRole("link", { name: "Post your goal" }).click();
  await visitor.waitForURL(`${BASE}/`);
  step("public page hides the result until you vote");

  await me.reload();
  await me.getByText("of strangers doubt you").waitFor();
  await me.waitForTimeout(1200);
  await shot(me, "12-result");
  await card("13-card-doubted");
  await sql`update goals set believe_count = 83, doubt_count = 17 where slug = ${slug}`;
  await card("14-card-believed");
  await sql`update goals set believe_count = 1, doubt_count = 5 where slug = ${slug}`;
  const x = await me.getByRole("link", { name: "Share on X" }).getAttribute("href");
  assert.equal(new URL(x).searchParams.get("text"), "83% of strangers think I'll fail. See you on 31 Dec 2027.");
  assert.equal(new URL(x).searchParams.get("url"), `${BASE}/g/${slug}`);
  await me.getByRole("button", { name: "Copy link" }).click();
  assert.equal(await me.evaluate(() => navigator.clipboard.readText()), `${BASE}/g/${slug}`);
  const [download] = await Promise.all([me.waitForEvent("download"), me.getByRole("link", { name: "Download image" }).click()]);
  assert.match(download.suggestedFilename(), /\.png$/);
  step("result page, share card and all four share buttons");

  await me.getByRole("button", { name: "Copy private link" }).click();
  const link = await me.evaluate(() => navigator.clipboard.readText());
  const laptop = await newPage({ viewport: { width: 1280, height: 860 }, hasTouch: false, reducedMotion: "reduce" });
  await laptop.goto(link);
  await laptop.waitForURL("**/me");
  await laptop.getByText("of strangers doubt you").waitFor();
  await shot(laptop, "15-result-desktop");
  await laptop.goto(`${BASE}/g/${slug}`);
  await laptop.getByText("This is your goal").waitFor();
  await laptop.goto(`${BASE}/vote`);
  await laptop.getByText("Will they actually do it?").waitFor();
  await shot(laptop, "16-vote-desktop");
  await laptop.goto(`${BASE}/leaderboard`);
  await shot(laptop, "17-leaderboard-desktop");
  const stranger = await newPage({ viewport: { width: 1280, height: 860 }, hasTouch: false });
  await stranger.goto(BASE);
  await shot(stranger, "18-landing-desktop");
  await stranger.goto(`${BASE}/manage#wrong`);
  await stranger.getByText("We couldn’t open that link.").waitFor();
  step("private link restores the goal on another device");

  const [bakery] = await sql`select slug from goals where body = 'Open a small bakery'`;
  const reporter = await newPage();
  await reporter.goto(`${BASE}/g/${bakery.slug}`);
  await reporter.getByRole("button", { name: "Report this goal" }).click();
  await reporter.getByRole("button", { name: "Report it" }).click();
  await reporter.getByText("Your report was sent").waitFor();
  await call(`/api/goals/${bakery.slug}/report`);
  await call(`/api/goals/${bakery.slug}/report`);
  assert.equal((await reporter.reload()).status(), 404);
  step("three reports hide a goal");

  const offline = await newPage();
  await offline.goto(`${BASE}/vote`);
  await offline.route("**/api/**", (r) => r.abort());
  const waiting = await offline.locator("article h1").innerText();
  await offline.getByRole("button", { name: "Will do it" }).click();
  await offline.getByText("You seem to be offline.").waitFor();
  assert.equal(await offline.locator("article h1").innerText(), waiting); // the card comes back
  await shot(offline, "19-vote-error");

  await me.goto(`${BASE}/me`);
  await me.getByRole("button", { name: "Delete my goal" }).click();
  await shot(me, "20-delete");
  await me.getByRole("button", { name: "Delete", exact: true }).click();
  await me.getByLabel("In 2027, I will").waitFor();
  assert.equal((await fetch(`${BASE}/g/${slug}`)).status, 404);
  assert.equal((await fetch(`${BASE}/g/${slug}/card.png`)).status, 404);
  step("owner deletes the goal");
}
