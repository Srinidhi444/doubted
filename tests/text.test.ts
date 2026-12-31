import { describe, expect, it } from "vitest";
import { networkOf } from "@/lib/hash";
import { checkGoal, checkName } from "@/lib/moderation";
import { cardGoal, percent, shareLine, toResult } from "@/lib/result";

describe("goals that should pass", () => {
  it.each([
    "Run 500 kms before December", "Graduate magna cum laude", "Save 100 000 000 rupees",
    "Save $1,000,000,000 for a rocket", "Lose 10kg. In March, run a 10k", "Learn Node.js and ASP.net",
    "Blow up my small business", "Kill it at my new job", "Adopt a Maine coon", "Cut myself off from sugar",
    "Shoot my friend's wedding", "Read 52 books & finish 3 courses", "Beat my dad at chess",
    "Get my grandparents to call me weekly", "Move to Sussex", "हर दिन योग करूँगा", "Apprendre à nager à 40 ans",
    "Pass the class 12 exam with 95%", "Hit 100k followers", "Quit smoking", "Finish my B.Com, then an M.Com", "Get 8.5 IELTS",
    "Attack my to-do list every morning", "Finish by 31-12-2027", "Stop hurting. Start healing",
  ])("%s", (goal) => expect(checkGoal(goal)).toEqual({ ok: true, value: goal }));
});

describe("goals that should be blocked", () => {
  it.each([
    "Follow https://spam.example", "Visit spam.com", "Find me on x.com", "Go to spam dot com", "bit.ly/abc", "mysite.in",
    "Email me@mail.com", "Call 98765 43210", "Reach +1 415 555 0100", "Find me @someone", "DM me for deals", "my insta is foo",
    "k i l l myself", "Kill myself", "commit su1cide", "end my life", "cut myself",
    "kill my boss", "Murder everyone", "bomb the school", "shoot my neighbour", "I'll hunt you down",
    "watch more p0rn", "p o r n every day", "send nüdes", "get laid", "f\u200Buck it all",
    "hate every f4ggot", "niggers",
  ])("%s", (goal) => expect(checkGoal(goal).ok).toBe(false));
});

it("tidies whitespace and counts characters, not bytes", () => {
  expect(checkGoal("  Run \n  far ")).toEqual({ ok: true, value: "Run far" });
  expect(checkGoal("é".repeat(100)).ok).toBe(true);
  expect(checkGoal("é".repeat(101)).ok).toBe(false);
  expect(checkGoal("12345").ok).toBe(false);
});

it("accepts first names and nicknames", () => {
  for (const name of ["Asha", "Sri_07", "J.", "3laa", "x".repeat(30), "Zoë", "Anne-Marie", "D'Arcy", "श्री"]) expect(checkName(name).ok, name).toBe(true);
  for (const name of ["", "   ", "a.com", "@asha", "<script>", "99999", "x".repeat(31)]) expect(checkName(name).ok, name).toBe(false);
});

describe("the share line", () => {
  it("uses the real percent", () => {
    expect(shareLine(toResult(17, 83))).toBe("83% of strangers think I'll fail. See you on 31 Dec 2027.");
    expect(shareLine(toResult(83, 17))).toBe("83% of strangers believe in me.");
    expect(shareLine(toResult(4, 0))).toBe("Will I actually do it? You decide.");
    expect(shareLine(toResult(5, 5))).toMatch(/^50% of strangers think/);
  });
  it("never rounds up to a unanimous vote", () => {
    expect(percent(999, 1000)).toBe(99);
    expect(percent(1, 1000)).toBe(1);
    expect(percent(7, 7)).toBe(100);
  });
  it("follows the majority when the percent rounds to 50", () => {
    expect(shareLine(toResult(501, 499))).toMatch(/believe in me/);
  });
});

it("draws only goals the bundled fonts can spell correctly", () => {
  for (const ok of ["Run a marathon", "Apprendre à nager", "Прочитать 50 книг", "Học tiếng Anh", "Save ₹1,00,000"]) expect(cardGoal(ok)).toBe(ok);
  expect(cardGoal("Run 🏃🏽‍♀️ a marathon 🇮🇳")).toBe("Run a marathon");
  for (const no of ["हर दिन योग", "学习中文", "تعلم السباحة", "Learn योग"]) expect(cardGoal(no)).toBeNull();
});

it("treats an IPv6 /64 as one network", () => {
  expect(networkOf("2001:db8:1:2:aaaa::1")).toBe(networkOf("2001:0db8:1:2:bbbb:1:2:3"));
  expect(networkOf("2001:db8:1:2::1")).not.toBe(networkOf("2001:db8:1:3::1"));
  expect(networkOf("::ffff:1.2.3.4")).toBe("1.2.3.4");
});
