"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, errorText } from "@/lib/client";
import { Message } from "./message";

/** The secret sits after the # so it never reaches server logs or referrers. */
export function ManageLink() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api("/api/manage", "POST", { token: window.location.hash.slice(1) })
      .then(() => router.replace("/me"))
      .catch((e) => setError(errorText(e)));
  }, [router]);

  if (error) {
    return (
      <Message title="We couldn’t open that link." action={<Link href="/" className="btn btn-solid">Go to the start</Link>}>
        {error}
      </Message>
    );
  }
  return <p role="status" className="wait my-auto font-serif text-4xl">Finding your goal</p>;
}
