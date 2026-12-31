// Drives the production build in Chrome at 360px, against a real Postgres.
//   E2E_DATABASE_URL=postgres://... npm run e2e
// Creates its own temporary database and drops it afterwards. Run `npm run build` first.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import postgres from "postgres";

const adminUrl = process.env.E2E_DATABASE_URL;
if (!adminUrl) throw new Error("Set E2E_DATABASE_URL to a Postgres server where databases can be created");
const PORT = process.env.E2E_PORT ?? "3107";
const BASE = `http://localhost:${PORT}`;
const SHOTS = process.env.E2E_SHOTS ?? "e2e/shots";
mkdirSync(SHOTS, { recursive: true });

const name = `e2e_${Date.now()}_${PORT}`;
const admin = postgres(adminUrl, { max: 1 });
await admin.unsafe(`create database ${name}`);
const url = new URL(adminUrl);
url.pathname = `/${name}`;
const sql = postgres(url.href, { max: 2, onnotice: () => {} });
for (const f of readdirSync("supabase/migrations").sort())
  await sql.unsafe(readFileSync(`supabase/migrations/${f}`, "utf8"));

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", PORT], {
  env: { ...process.env, DATABASE_URL: "", POSTGRES_URL: `${url.href}?sslmode=require&supa=base-pooler.x`, IP_HASH_SECRET: "e2e".repeat(12), NEXT_PUBLIC_SITE_URL: BASE },
  stdio: ["ignore", "inherit", "inherit"],
});
const browser = await chromium.launch({ channel: "chrome" });
const problems = [];
let ip = 1;

async function newPage(options = {}) {
  const context = await browser.newContext({
    // Normal steps take well under a second, so fail fast.
    viewport: { width: 360, height: 740 }, hasTouch: true, deviceScaleFactor: 2,
    extraHTTPHeaders: { "x-forwarded-for": `10.0.0.${ip++}` }, ...options,
  });
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: BASE });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/status of 4\d\d|ERR_FAILED/.test(m.text())) problems.push(`console: ${m.text()}`);
  });
  return page;
}
async function shot(page, label) {
  await page.waitForTimeout(400);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (wide > 0) problems.push(`${label}: scrolls sideways by ${wide}px`);
  await page.screenshot({ path: `${SHOTS}/${label}.png`, fullPage: true });
}
/** The same page at laptop size, as the same visitor. */
async function desktop(page, path, label) {
  const phone = page.viewportSize();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(BASE + path);
  await page.waitForTimeout(1200);
  await shot(page, `desktop-${label}`);
  await page.setViewportSize(phone);
}
async function call(path, body, method = "POST") {
  const res = await fetch(BASE + path, {
    signal: AbortSignal.timeout(10_000), method, body: body && JSON.stringify(body),
    headers: { origin: BASE, "x-forwarded-for": `10.1.${ip >> 8}.${ip++ & 255}`, "content-type": "application/json" },
  });
  return { status: res.status, body: await res.json(), cookies: res.headers.getSetCookie() };
}
async function postGoal(page, goal, country = "IN") {
  await page.goto(BASE);
  await page.getByLabel("In 2027, I will").fill(goal);
  await page.getByLabel("First name").fill("Asha");
  await page.getByLabel("Country").selectOption(country);
  await page.getByRole("button", { name: "Let strangers decide" }).click();
  await page.waitForURL("**/vote");
}

// The whole run takes about 20 seconds. Closing the browser makes a stuck step fail.
const watchdog = setTimeout(() => {
  problems.push("stopped after 75 seconds");
  void browser.close();
}, 75_000);

const ctx = { BASE, sql, newPage, shot, desktop, call, postGoal, assert, step: (s) => console.log(`ok  ${s}`), writeFileSync, SHOTS };
try {
  for (let i = 0; ; i++) {
    if (await fetch(`${BASE}/leaderboard`).then((r) => r.ok, () => false)) break;
    if (i > 60) throw new Error("The server didn't start");
    await new Promise((r) => setTimeout(r, 250));
  }
  for (const file of readdirSync("e2e").filter((f) => f.endsWith(".flow.mjs")).sort())
    await (await import(`./${file}`)).default(ctx);
  assert.deepEqual(problems, []);
  console.log("All browser checks passed");
} catch (error) {
  console.error(error, problems);
  process.exitCode = 1;
} finally {
  clearTimeout(watchdog);
  await browser.close();
  server.kill();
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(server.pid), "/t", "/f"], { stdio: "ignore" });
  await sql.end();
  await admin.unsafe(`drop database ${name} with (force)`);
  await admin.end();
}
