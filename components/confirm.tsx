"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, errorText } from "@/lib/client";
import { ANONYMOUS } from "@/lib/config";
import type { ConfirmationRequest } from "@/lib/service";
import { Byline } from "./goal-byline";
import { ErrorNote, Message } from "./message";

export function Confirm() {
  const token = useRef("");
  const [request, setRequest] = useState<ConfirmationRequest | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<boolean | null>(null);

  useEffect(() => {
    token.current = window.location.hash.slice(1);
    api<ConfirmationRequest>("/api/confirm/view", "POST", { token: token.current })
      .then(setRequest)
      .catch((e) => setFatal(errorText(e)));
  }, []);

  async function send(confirmed: boolean) {
    setBusy(true);
    setError(null);
    try {
      await api("/api/confirm", "POST", { token: token.current, confirmed });
      setAnswer(confirmed);
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(false);
  }

  const post = <Link href="/" className="btn btn-solid">Post your goal</Link>;
  if (fatal) return <Message title="We couldn’t open that link." action={post}>{fatal}</Message>;
  if (!request) return <p role="status" className="wait my-auto font-serif text-4xl">Finding the goal</p>;
  const name = request.goal.name === ANONYMOUS ? "Someone you know" : request.goal.name;
  if (answer !== null) {
    return (
      <Message title={answer ? "It’s official. Done." : "Thanks for being honest."} action={post}>
        {answer ? "The goal is now marked as done." : "The goal stays open. You can be asked again later."}
      </Message>
    );
  }

  return (
    <div className="rise focus-column my-auto flex flex-col gap-9">
      <div className="flex flex-col gap-4">
        <p>{name} set this goal for 2027 and asked you to confirm it.</p>
        <h1 className="goal text-5xl leading-[1.05] sm:text-6xl">{request.goal.body}</h1>
        <Byline goal={request.goal} />
      </div>
      {(request.note || request.url) && (
        <div className="flex flex-col gap-2 border-l border-line pl-4 leading-relaxed">
          {request.note && <p className="[overflow-wrap:anywhere]">{request.note}</p>}
          {request.url && (
            <a href={request.url} target="_blank" rel="noopener noreferrer nofollow ugc" className="link">
              See the proof on {new URL(request.url).hostname}
            </a>
          )}
        </div>
      )}
      <div className="flex flex-col gap-4">
        <h2 className="font-serif text-3xl">Did they actually do it?</h2>
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="grid grid-cols-2 gap-3">
          <button className="btn" disabled={busy} onClick={() => send(false)}>Not yet</button>
          <button className="btn" disabled={busy} onClick={() => send(true)}>Yes, done</button>
        </div>
        <p className="text-sm text-muted">You can only answer once.</p>
      </div>
    </div>
  );
}
