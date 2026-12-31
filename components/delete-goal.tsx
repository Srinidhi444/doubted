"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { api, errorText } from "@/lib/client";
import { ErrorNote } from "./message";

export function DeleteGoal() {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await api("/api/me", "DELETE");
      router.push("/");
      router.refresh();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }
  return (
    <>
      <button className="link text-muted" onClick={() => dialog.current?.showModal()}>Delete my goal</button>
      <dialog
        ref={dialog} aria-labelledby="delete-title"
        className="m-auto w-[calc(100%-2.5rem)] max-w-md rounded-lg border border-line bg-paper p-7 text-base text-ink backdrop:bg-ink/40"
      >
        <h2 id="delete-title" className="font-serif text-3xl">Delete your goal?</h2>
        <p className="mb-6 mt-3 leading-relaxed text-muted">
          The goal and every vote on it will be gone for good.
        </p>
        {error && <div className="mb-5"><ErrorNote>{error}</ErrorNote></div>}
        <div className="grid grid-cols-2 gap-3">
          <button className="btn btn-quiet" disabled={busy} onClick={() => dialog.current?.close()}>Keep it</button>
          <button className="btn btn-solid" disabled={busy} onClick={remove}>{busy ? "Deleting" : "Delete"}</button>
        </div>
      </dialog>
    </>
  );
}
