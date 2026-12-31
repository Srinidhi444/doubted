import { MIN_VOTES_FOR_RESULT } from "@/lib/config";
import type { Result as ResultData, Stage } from "@/lib/result";
import { BigPercent } from "./big-percent";

export function ResultView({
  result, about, stage = "open",
}: {
  result: ResultData;
  about: "you" | "this";
  stage?: Stage;
}) {
  const votes = `${result.total.toLocaleString("en")} ${result.total === 1 ? "vote" : "votes"}`;
  if (result.doubtPct === null) {
    return (
      <div className="flex flex-col gap-3">
        <h1 className="font-serif text-5xl leading-[1.05] sm:text-6xl">
          {stage === "open" ? "Strangers are still deciding" : "Too few votes to call"}
        </h1>
        <p className="text-muted">
          {stage === "open"
            ? `${votes} so far. The percent appears at ${MIN_VOTES_FOR_RESULT}.`
            : `${votes}. A percent needs at least ${MIN_VOTES_FOR_RESULT}.`}
        </p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      <BigPercent value={result.doubtPct} />
      <div>
        <h1 className="font-serif text-3xl sm:text-4xl">of strangers {stage === "open" ? "doubt" : "doubted"} {about}</h1>
        <p className="mt-2 text-muted">{votes}</p>
      </div>
    </div>
  );
}
