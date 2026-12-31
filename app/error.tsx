"use client";
import { Message } from "@/components/message";

export default function ErrorPage() {
  return (
    <Message
      title="Something went wrong."
      action={<button className="btn btn-solid" onClick={() => window.location.reload()}>Try again</button>}
    >
      It&apos;s on our side, not yours. Trying again usually works.
    </Message>
  );
}
