"use client";
import { useEffect, useRef, useState } from "react";

const DURATION = 900;

/** Counts up from zero once. Screen readers and reduced motion get the final number. */
export function BigPercent({ value }: { value: number }) {
  const [shown, setShown] = useState<number | null>(null);
  const frame = useRef(0);

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const begin = performance.now();
    const step = (now: number) => {
      const t = still ? 1 : Math.min(1, Math.max(0, (now - begin) / DURATION));
      setShown(Math.round(value * (1 - (1 - t) ** 3)));
      if (t < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame.current);
  }, [value]);

  return (
    <p className="font-serif text-[8.5rem] leading-[0.8] tracking-tight text-accent tabular-nums sm:text-[13rem]">
      <span className="sr-only">{value}%</span>
      <span aria-hidden style={{ visibility: shown === null ? "hidden" : "visible" }}>{shown ?? value}%</span>
    </p>
  );
}
