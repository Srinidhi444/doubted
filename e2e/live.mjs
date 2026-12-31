// Smoke test for a deployed site. Posts one goal, votes on it, then deletes it.
// It never votes on anyone else's goal.
//   node e2e/live.mjs https://your-site
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const BASE = process.argv[2];
const browser = await chromium.launch({ channel: "chrome" });
const open = async () => {
  const page = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
  page.setDefaultTimeout(12_000);
  page.on("pageerror", (e) => { console.error("page error", e.message); process.exitCode = 1; });
  return page;
};
const me = await open();
let posted = false;
try {
  await me.goto(BASE);
  await me.getByLabel("In 2027, I will").fill("Check that this site works");
  console.log("country guessed:", await me.getByLabel("Country").inputValue());
  await me.getByLabel("First name").fill("Tester");
  await me.getByLabel("Country").selectOption("IN");
  await me.getByRole("switch", { name: "Hide my name" }).check();
  const [res] = await Promise.all([
    me.waitForResponse((r) => r.url().endsWith("/api/goals")),
    me.getByRole("button", { name: "Let strangers decide" }).click(),
  ]);
  assert.equal(res.status(), 200, await res.text());
  posted = true;
  const url = `${BASE}/g/${(await res.json()).slug}`;
  await me.waitForURL("**/vote");
  console.log("ok  posted");
  for (const page of ["/goals", `/g/${url.split("/").pop()}`]) {
    const html = await (await fetch(BASE + page)).text();
    assert.ok(html.includes("Check that this site works") && html.includes("Anonymous"), page);
    assert.ok(!html.includes("Tester"), `hidden name in ${page}`);
  }
  console.log("ok  listed on /goals, with the name hidden");
  const guest = await open();
  await guest.goto(url);
  const og = await guest.locator('meta[property="og:image"]').getAttribute("content");
  assert.ok(og.startsWith(BASE), og);
  const t = Date.now();
  const img = await fetch(og);
  const png = Buffer.from(await img.arrayBuffer());
  assert.deepEqual([img.status, png.readUInt32BE(16), png.readUInt32BE(20)], [200, 1200, 630]);
  console.log(`ok  share card, ${Date.now() - t}ms`);
  await guest.getByRole("button", { name: "Will do it" }).click();
  await guest.getByText("1 vote so far").waitFor();
  const again = await guest.evaluate((u) => fetch(u, { method: "POST", body: '{"believes":true}' }).then((r) => r.status),
    `/api/goals/${url.split("/").pop()}/vote`);
  const own = await me.evaluate((u) => fetch(u, { method: "POST", body: '{"believes":true}' }).then((r) => r.status),
    `/api/goals/${url.split("/").pop()}/vote`);
  assert.deepEqual([again, own], [409, 403]);
  console.log("ok  vote counted; duplicate and self-vote refused");
} finally {
  if (posted) {
    const status = await me.evaluate(() => fetch("/api/me", { method: "DELETE" }).then((r) => r.status));
    console.log(status === 200 ? "ok  test goal deleted" : `TEST GOAL NOT DELETED (${status})`);
  }
  await browser.close();
}
