import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { APP_NAME, siteUrl } from "./config";
import { cardGoal, shareLine, type Result, type Stage } from "./result";

const font = (file: string) => readFile(path.join(process.cwd(), "assets", file));
const fonts = Promise.all([font("InstrumentSerif-Regular.ttf"), font("Geist-Medium.ttf")]);

const PAPER = "#FAF8F4";
const INK = "#1A1A1A";
const ACCENT = "#E5482D";

type Look = { bg: string; text: string; number: string; dot: string };
const LOOKS = {
  doubted: { bg: ACCENT, text: PAPER, number: PAPER, dot: PAPER },
  believed: { bg: PAPER, text: INK, number: ACCENT, dot: ACCENT },
  dark: { bg: INK, text: PAPER, number: PAPER, dot: ACCENT },
} satisfies Record<string, Look>;

// A question mark on the same 10 by 10 grid.
const QUESTION = [
  "..........", "...####...", "..##..##..", "..##..##..", "......##..",
  ".....##...", "....##....", "....##....", "..........", "....##....",
].join("");

const GRID = 330;
const CELL = GRID / 10;

/** One dot per percent. Filled dots are the people the number is about. */
function Dots({ look, filled }: { look: Look; filled: (i: number) => boolean }) {
  return (
    <svg width={GRID} height={GRID} viewBox={`0 0 ${GRID} ${GRID}`}>
      {Array.from({ length: 100 }, (_, i) => {
        const at = { cx: (i % 10) * CELL + CELL / 2, cy: Math.floor(i / 10) * CELL + CELL / 2 };
        return filled(i) ? (
          <circle key={i} {...at} r={12.5} fill={look.dot} />
        ) : (
          <circle key={i} {...at} r={11.5} fill="none" stroke={look.text} strokeWidth={2} strokeOpacity={0.45} />
        );
      })}
    </svg>
  );
}

export type ShareCard = {
  body: string;
  name: string;
  country: string;
  isExample: boolean;
  result: Result;
  stage: Stage;
};

/** The 1200x630 image. It never touches the network, so link previews stay fast. */
export async function renderShareCard(goal: ShareCard, headers: Record<string, string> = {}) {
  const [serif, sans] = await fonts;
  const line = shareLine(goal.result, goal.stage).replaceAll("'", "’");
  const [, pct, rest] = line.match(/^(\d+)% (.*)$/) ?? [null, null, line];
  // Each sentence gets its own line, so the date never splits.
  const sentences = rest!.split(/(?<=[.?]) /);
  const doubted = (goal.result.doubtPct ?? 0) >= 50;
  const look = pct === null || goal.stage === "done" ? LOOKS.dark : doubted ? LOOKS.doubted : LOOKS.believed;

  const body = cardGoal(goal.body);
  const name = cardGoal(goal.name);
  const length = body?.length ?? 0;
  const byline = [name, goal.country, goal.isExample && "example goal"].filter(Boolean).join(", ");

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", flexDirection: "column",
          justifyContent: "space-between", padding: "48px 60px 52px", background: look.bg,
          color: look.text, fontFamily: "Serif, Sans",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontFamily: "Sans", fontSize: 26 }}>
            <span>{byline}</span>
            <span>{new URL(siteUrl()).host}</span>
          </div>
          <div style={{ display: "flex", fontSize: length > 60 ? 48 : 60, lineHeight: 1.05, paddingBottom: 14, maxHeight: 146, overflow: "hidden", textWrap: "balance" }}>
            {body ? `“${body}”` : "My goal for 2027"}
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            {pct && (
              <div style={{ display: "flex", fontSize: length > 60 ? 240 : 290, lineHeight: 0.74, color: look.number, letterSpacing: -8 }}>
                {pct}%
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", fontSize: pct ? 46 : 84, lineHeight: 1.08 }}>
              {sentences.map((s) => <div key={s} style={{ display: "flex" }}>{s}</div>)}
            </div>
          </div>
          <div style={{ display: "flex", position: "relative" }}>
            <Dots look={look} filled={pct ? (i) => i < Number(pct) : (i) => QUESTION[i] === "#"} />
            {goal.stage === "done" && (
              <div
                style={{
                  position: "absolute", left: 18, top: 105, display: "flex", padding: "2px 34px 14px",
                  background: PAPER, color: INK, border: `6px solid ${INK}`, borderRadius: 10,
                  fontSize: 112, lineHeight: 1, transform: "rotate(-9deg)",
                }}
              >
                Done.
              </div>
            )}
          </div>
        </div>
      </div>
    ),
    {
      width: 1200, height: 630, headers,
      fonts: [
        { name: "Serif", data: serif, weight: 400 },
        { name: "Sans", data: sans, weight: 500 },
      ],
    },
  );
}

export const cardFileName = (slug: string) => `${APP_NAME.toLowerCase()}-${slug}.png`;

/** The preview for the site itself. */
export async function renderHomeCard() {
  const [serif, sans] = await fonts;
  const look = LOOKS.doubted;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", flexDirection: "column",
          justifyContent: "space-between", padding: "48px 60px 52px", background: look.bg,
          color: look.text, fontFamily: "Serif",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 52 }}>{APP_NAME}</span>
          <span style={{ fontFamily: "Sans", fontSize: 26 }}>{new URL(siteUrl()).host}</span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 34 }}>
            <div style={{ display: "flex", flexDirection: "column", fontSize: 118, lineHeight: 0.98 }}>
              <span>One goal for 2027.</span>
              <span>Will you</span>
              <span>actually do it?</span>
            </div>
            <span style={{ fontFamily: "Sans", fontSize: 30 }}>Post it. Strangers vote.</span>
          </div>
          <Dots look={look} filled={(i) => QUESTION[i] === "#"} />
        </div>
      </div>
    ),
    {
      width: 1200, height: 630,
      fonts: [
        { name: "Serif", data: serif, weight: 400 },
        { name: "Sans", data: sans, weight: 500 },
      ],
    },
  );
}
