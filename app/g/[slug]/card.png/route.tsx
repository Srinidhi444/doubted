import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { APP_NAME, siteUrl } from "@/lib/config";
import { getDb } from "@/lib/db";
import { cardGoal, shareLine } from "@/lib/result";
import { getShareGoal } from "@/lib/service";

const font = (file: string) => readFile(path.join(process.cwd(), "assets", file));
const fonts = Promise.all([font("InstrumentSerif-Regular.ttf"), font("Geist-Medium.ttf")]);

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const goal = await getShareGoal(await getDb(), (await params).slug);
  if (!goal) return new Response("Not found", { status: 404 });
  const [serif, sans] = await fonts;

  const line = shareLine(goal.result, goal.stage);
  const [, pct, rest] = line.match(/^(\d+%) (.*)$/) ?? [null, null, line];
  // With a percent, each sentence gets its own line, so the date never splits.
  const sentences = (pct ? rest!.split(/(?<=\.) /) : [rest!]).map((s) => s.replaceAll("'", "’"));
  const body = cardGoal(goal.body);
  const name = cardGoal(goal.name);
  const length = body?.length ?? 0;
  const headers: Record<string, string> = {
    "Cache-Control": "public, max-age=0, s-maxage=60",
  };
  if (new URL(req.url).searchParams.has("download"))
    headers["Content-Disposition"] = `attachment; filename="${APP_NAME.toLowerCase()}-${goal.slug}.png"`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", flexDirection: "column",
          justifyContent: "space-between", padding: "60px 72px", background: "#FAF8F4",
          color: "#1A1A1A", fontFamily: "Serif, Sans",
        }}
      >
        <div style={{ display: "flex", fontSize: length > 60 ? 52 : 64, lineHeight: 1.1, maxHeight: 230, overflow: "hidden", textWrap: "balance" }}>
          {body ? `“${body}”` : "My goal for 2027"}
        </div>
        <div style={{ display: "flex", fontFamily: "Sans", fontSize: 26, color: "#66625B" }}>
          {name ? `${name}, ${goal.country}` : goal.country}
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 36 }}>
          {pct && (
            <div style={{ display: "flex", fontSize: length > 60 ? 210 : 250, lineHeight: 0.8, color: "#E5482D", letterSpacing: -6 }}>
              {pct}
            </div>
          )}
          <div style={{ display: "flex", flex: 1, fontSize: pct ? 50 : 84, lineHeight: 1.1, flexDirection: "column" }}>
            {sentences.map((s) => <div key={s} style={{ display: "flex" }}>{s}</div>)}
          </div>
        </div>
        <div
          style={{
            display: "flex", justifyContent: "space-between", borderTop: "2px solid #DEDAD2",
            paddingTop: 26, fontFamily: "Sans", fontSize: 26,
          }}
        >
          <span>{goal.isExample ? `${APP_NAME} (example goal)` : APP_NAME}</span>
          <span>{new URL(siteUrl()).host}</span>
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
