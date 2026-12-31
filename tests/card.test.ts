import { mkdirSync, writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import { toResult, type Stage } from "@/lib/result";
import { renderHomeCard, renderShareCard } from "@/lib/share-card";

const LONG = "Walk every single street in my home city, photograph the doors, and print a book for my grandma";
const cases: [string, string, number, number, Stage][] = [
  ["doubted", "Run a marathon in under four hours", 17, 83, "open"],
  ["believed", "Call my grandmother every Sunday", 72, 28, "open"],
  ["undecided", "Open a small bakery", 1, 1, "open"],
  ["done", "Cycle from Pune to Goa", 17, 83, "done"],
  ["unanimous-long", LONG, 0, 9, "open"],
  ["done-undecided", "Learn to swim", 1, 0, "done"],
  ["over", "Write a novel", 40, 60, "over"],
  ["hindi", "हर सुबह दौड़ना और योग करना", 1, 1, "open"],
];

it.each(cases)("draws the %s card at 1200x630 and small enough for link previews", async (label, body, yes, no, stage) => {
  const res = await renderShareCard({
    body, name: "Asha", country: "India", isExample: false, result: toResult(yes, no), stage,
  });
  const png = Buffer.from(await res.arrayBuffer());
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  expect(png.length).toBeLessThan(300_000); // WhatsApp skips larger images
  mkdirSync("e2e/shots", { recursive: true });
  writeFileSync(`e2e/shots/card-${label}.png`, png);
});

it("draws the homepage preview", async () => {
  const png = Buffer.from(await (await renderHomeCard()).arrayBuffer());
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  expect(png.length).toBeLessThan(300_000);
  writeFileSync("e2e/shots/card-home.png", png);
});
