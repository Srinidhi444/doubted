"use client";
import { useState } from "react";

export function CopyButton({
  text, path, label, className = "btn btn-quiet",
}: {
  text?: string;
  /** Copied as a full address on the current site. */
  path?: string;
  label: string;
  className?: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const value = () => text ?? new URL(path!, window.location.origin).href;

  async function copy() {
    try {
      await navigator.clipboard.writeText(value());
      setState("copied");
      window.setTimeout(() => setState("idle"), 2000);
    } catch {
      setState("failed");
    }
  }
  if (state === "failed") {
    return (
      <input
        readOnly autoFocus aria-label={label} className="field text-sm" value={value()}
        onFocus={(e) => e.currentTarget.select()}
      />
    );
  }
  return (
    <button type="button" className={className} onClick={copy}>
      <span aria-live="polite">{state === "copied" ? "Copied" : label}</span>
    </button>
  );
}
