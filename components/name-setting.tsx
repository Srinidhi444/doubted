"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, errorText } from "@/lib/client";
import { ANONYMOUS } from "@/lib/config";
import { ErrorNote } from "./message";
import { Switch } from "./switch";

export function NameSetting({ name, hidden }: { name: string; hidden: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(hidden);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function change(next: boolean) {
    setOn(next);
    setBusy(true);
    setError(null);
    try {
      await api("/api/me", "PATCH", { hideName: next });
      router.refresh();
    } catch (e) {
      setOn(!next);
      setError(errorText(e));
    }
    setBusy(false);
  }
  return (
    <div className="flex flex-col gap-3 py-6">
      <Switch label="Hide my name" note="Your goal is still public." checked={on} disabled={busy} onChange={change} />
      <p className="text-sm leading-relaxed text-muted" aria-live="polite">
        Shown as {on ? ANONYMOUS : name}.{on && " Previews already shared in other apps may keep your name."}
      </p>
      {error && <ErrorNote>{error}</ErrorNote>}
    </div>
  );
}
