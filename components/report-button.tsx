"use client";
import { useState } from "react";
import { api, errorText } from "@/lib/client";

export function ReportButton({ slug, onReported }: { slug: string; onReported?: () => void }) {
  const [step, setStep] = useState<"idle" | "ask" | "busy" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  async function report() {
    setStep("busy");
    setError(null);
    try {
      await api(`/api/goals/${slug}/report`, "POST");
      setStep("done");
      onReported?.();
    } catch (e) {
      setError(errorText(e));
      setStep("ask");
    }
  }

  return (
    <div className="flex min-h-11 flex-wrap items-center gap-x-4 text-sm text-muted" aria-live="polite">
      {step === "idle" && <button className="link" onClick={() => setStep("ask")}>Report this goal</button>}
      {step === "done" && <span>Thanks. Your report was sent.</span>}
      {(step === "ask" || step === "busy") && (
        <>
          <span>{error ?? "Is it harmful, hateful or private?"}</span>
          <button className="link text-ink" disabled={step === "busy"} onClick={report}>Report it</button>
          <button className="link" disabled={step === "busy"} onClick={() => setStep("idle")}>Cancel</button>
        </>
      )}
    </div>
  );
}
