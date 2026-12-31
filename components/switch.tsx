"use client";
import { useId } from "react";

export function Switch({
  label, note, checked, disabled, onChange,
}: {
  label: string;
  note: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-center justify-between gap-6">
      <div>
        <label htmlFor={id}>{label}</label>
        <p id={`${id}-note`} className="text-sm leading-relaxed text-muted">{note}</p>
      </div>
      <input
        id={id} type="checkbox" role="switch" aria-describedby={`${id}-note`}
        checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)}
        className="relative h-8 w-14 shrink-0 cursor-pointer appearance-none rounded-full border border-[#8f8a81] bg-transparent transition-colors before:absolute before:left-1 before:top-1/2 before:size-5 before:-translate-y-1/2 before:rounded-full before:bg-ink before:transition-transform checked:border-ink checked:bg-ink checked:before:translate-x-6 checked:before:bg-paper disabled:opacity-55"
      />
    </div>
  );
}
