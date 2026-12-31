// Smoke test for a deployed site. Posts one goal, votes on it, then deletes it.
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
  await me.getByRole("button", { name: "Let strangers decide" }).click();
  await me.waitForURL("**/vote");
  posted = true;
  await me.getByText(/Vote 1 of|See your result|Now, what do/).first().waitFor();
  console.log("ok  posted");
  // Unlock only happens here when there are no other goals to vote on.
  await me.goto(`${BASE}/me`);
  assert.match(me.url(), /\/me$/, "other goals exist, so the result is still locked");
  await me.getByText("Strangers are still deciding").waitFor();
  const x = await me.getByRole("link", { name: "Share on X" }).getAttribute("href");
  const url = new URL(x).searchParams.get("url");
  assert.ok(url.startsWith(`${BASE}/g/`), `share link is ${url}`);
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
