import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AskConfirmation } from "@/components/ask-confirmation";
import { Done } from "@/components/done";
import { NameSetting } from "@/components/name-setting";
import { DeleteGoal } from "@/components/delete-goal";
import { SaveLink } from "@/components/save-link";
import { Message } from "@/components/message";
import { ResultView } from "@/components/result";
import { ShareButtons } from "@/components/share-buttons";
import { siteUrl } from "@/lib/config";
import { getDb } from "@/lib/db";
import { readVisitor } from "@/lib/http";
import { shareLine } from "@/lib/result";
import { getOwnGoal } from "@/lib/service";

export const metadata: Metadata = { title: "Your result", robots: { index: false } };

export default async function MePage() {
  const who = await readVisitor();
  const goal = await getOwnGoal(await getDb(), who);
  if (!goal) {
    return (
      <Message title="No goal here yet." action={<Link href="/" className="btn btn-solid">Post your goal</Link>}>
        If you posted one on another device, open your private link here to bring it back.
      </Message>
    );
  }
  if (!goal.unlocked || !goal.result) redirect("/vote");

  const line = shareLine(goal.result, goal.stage);
  const card = `/g/${goal.slug}/card.png?v=${goal.result.total}-${goal.stage}-${goal.hideName ? "a" : "n"}`;
  return (
    <div className="rise flex flex-col gap-12 lg:grid lg:grid-cols-2 lg:items-start lg:gap-20">
      <div className="flex flex-col gap-12 lg:sticky lg:top-12">
      <div className="flex flex-col gap-3">
        {goal.stage === "done" && <Done />}
        <p className="goal text-3xl leading-tight sm:text-4xl lg:text-5xl">{goal.body}</p>
      </div>
      <ResultView result={goal.result} about="you" stage={goal.stage} />
      </div>

      <div className="flex min-w-0 flex-col gap-12">

      {goal.hidden ? (
        <p className="border-l-2 border-accent pl-4 leading-relaxed">
          Several people reported this goal, so it&apos;s hidden while we review it. Nobody else can see or
          vote on it for now.
        </p>
      ) : (
        <section aria-label="Share" className="flex flex-col gap-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={card} width={1200} height={630} className="h-auto w-full rounded-lg border border-line"
            alt={`Share card. “${goal.body}” ${line}`}
          />
          <ShareButtons url={`${siteUrl()}/g/${goal.slug}`} text={line} download={`${card}&download=1`} />
        </section>
      )}

      <section aria-label="Your goal" className="divide-y divide-line border-y border-line">
        {goal.stage !== "done" && !goal.hidden && <AskConfirmation status={goal.confirmation} />}
        {goal.ownName && <NameSetting name={goal.ownName} hidden={goal.hideName} />}
        {who.ownerToken && (
          <div className="flex flex-col gap-4 py-6">
            <p className="text-sm leading-relaxed text-muted">
              Your private link opens this page on any device. Keep it somewhere safe. We can&apos;t recover it.
            </p>
            <SaveLink url={`${siteUrl()}/manage#${who.ownerToken}`} />
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-x-6 py-3 text-sm">
          <Link href="/vote" className="link">Vote on more goals</Link>
          <DeleteGoal />
        </div>
      </section>
      </div>
    </div>
  );
}
