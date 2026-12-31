"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, ApiError, errorText } from "@/lib/client";
import { GOAL_MAX, NAME_MAX } from "@/lib/config";
import { Switch } from "./switch";
import { ErrorNote } from "./message";

export function GoalForm({
  countries, defaultCountry,
}: {
  countries: { code: string; name: string }[];
  defaultCountry: string;
}) {
  const router = useRouter();
  const [goal, setGoal] = useState("");
  const [hideName, setHideName] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Lets the voting screen appear the moment the goal is posted.
  useEffect(() => router.prefetch("/vote"), [router]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    if (!goal.trim()) return setError("Write a goal first.");
    if (!String(form.get("firstName")).trim()) return setError("Add your first name or a nickname.");
    if (!form.get("country")) return setError("Choose your country.");
    setBusy(true);
    setError(null);
    try {
      await api("/api/goals", "POST", {
        goal, firstName: form.get("firstName"), hideName, country: form.get("country"),
      });
      router.push("/vote");
    } catch (err) {
      if (err instanceof ApiError && err.code === "already_posted") return router.push("/me");
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-7">
      <div>
        <div className="flex items-baseline justify-between text-sm text-muted">
          <label htmlFor="goal">In 2027, I will</label>
          <span aria-hidden className="tabular-nums">{goal.length}/{GOAL_MAX}</span>
        </div>
        <textarea
          id="goal"
          name="goal"
          rows={2}
          maxLength={GOAL_MAX}
          value={goal}
          onChange={(e) => setGoal(e.target.value.replace(/\n/g, " "))}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "form-error" : undefined}
          className="field goal field-sizing-content resize-none text-3xl leading-tight sm:text-4xl"
        />
      </div>
      <div className="grid gap-7 sm:grid-cols-2">
        <div>
          <label htmlFor="firstName" className="text-sm text-muted">First name or nickname</label>
          <input id="firstName" name="firstName" maxLength={NAME_MAX} autoComplete="given-name" className="field" />
        </div>
        <div>
          <label htmlFor="country" className="text-sm text-muted">Country</label>
          <select id="country" name="country" defaultValue={defaultCountry} className="field">
            <option value="" disabled>Choose one</option>
            {countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
        </div>
      </div>
      <Switch label="Hide my name" note="Your goal is still public." checked={hideName} onChange={setHideName} />
      {error && <ErrorNote id="form-error">{error}</ErrorNote>}
      <div className="flex flex-col gap-3">
        <button className="btn btn-solid w-full sm:w-auto sm:self-start" disabled={busy}>
          {busy ? "Posting" : "Let strangers decide"}
        </button>
        <p className="text-sm text-muted">{hideName ? "Your goal and country will be public." : "Your goal, name and country will be public."}</p>
      </div>
    </form>
  );
}
