"use client";
import { useState } from "react";
import { api, errorText } from "@/lib/client";
import { NOTE_MAX } from "@/lib/config";
import type { OwnGoal } from "@/lib/service";
import { CopyButton } from "./copy-button";
import { ErrorNote } from "./message";

const INTRO = {
  none: "Did it? Ask someone you trust to confirm, and your goal is marked as done.",
  waiting: "You've sent a link that hasn't been answered yet. A new one replaces it.",
  declined: "The person you asked said not yet. You can ask again when you're ready.",
  confirmed: "",
};

export function AskConfirmation({ status }: { status: OwnGoal["confirmation"] }) {
  const [open, setOpen] = useState(false);
  const [path, setPath] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ path: string }>("/api/me/confirmation", "POST", {
        note: form.get("note"), url: form.get("url"),
      });
      setPath(res.path);
    } catch (err) {
      setError(errorText(err));
    }
    setBusy(false);
  }

  if (path) {
    return (
      <div className="flex flex-col gap-4 py-6">
        <p className="text-sm leading-relaxed text-muted" role="status">
          Your link is ready. Send it to one person you trust. It works once, and we won&apos;t show it again.
        </p>
        <CopyButton path={path} label="Copy confirmation link" className="btn btn-solid sm:self-start" />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4 py-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-sm text-sm leading-relaxed text-muted">{INTRO[status]}</p>
        {!open && (
          <button className="btn btn-quiet shrink-0" onClick={() => setOpen(true)}>I did it</button>
        )}
      </div>
      {open && (
        <form onSubmit={submit} noValidate className="flex flex-col gap-6">
          <div>
            <label htmlFor="note" className="text-sm text-muted">Proof note (optional)</label>
            <textarea id="note" name="note" rows={2} maxLength={NOTE_MAX} className="field field-sizing-content resize-none" />
          </div>
          <div>
            <label htmlFor="url" className="text-sm text-muted">Proof link (optional)</label>
            <input id="url" name="url" type="url" inputMode="url" maxLength={500} className="field" />
          </div>
          <p className="text-sm text-muted">Only the person with the link will see these.</p>
          {error && <ErrorNote>{error}</ErrorNote>}
          <div className="grid grid-cols-2 gap-3">
            <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn btn-solid" disabled={busy}>{busy ? "Creating" : "Create link"}</button>
          </div>
        </form>
      )}
    </div>
  );
}
