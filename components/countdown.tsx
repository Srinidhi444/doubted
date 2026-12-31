"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function Countdown({ until, serverNow }: { until: string; serverNow: number }) {
  const router = useRouter();
  const [now, setNow] = useState(serverNow);
  const left = Math.max(0, Math.floor((Date.parse(until) - now) / 1000));
  const over = left === 0;

  useEffect(() => {
    if (over) {
      router.refresh();
      return;
    }
    // Follow the server's clock, in case this device's is wrong.
    const skew = serverNow - Date.now();
    const timer = window.setInterval(() => setNow(Date.now() + skew), 1000);
    return () => window.clearInterval(timer);
  }, [over, router, serverNow]);

  const parts = [
    [Math.floor(left / 86400), "days"], [Math.floor(left / 3600) % 24, "hours"],
    [Math.floor(left / 60) % 60, "minutes"], [left % 60, "seconds"],
  ] as const;
  return (
    <dl role="timer" className="grid w-full max-w-lg lg:max-w-none grid-cols-4 border-y border-line">
      {parts.map(([value, unit]) => (
        <div key={unit} className="flex flex-col-reverse gap-2 py-6">
          <dt className="text-xs text-muted sm:text-sm">{unit}</dt>
          <dd className="font-serif text-5xl leading-none tabular-nums sm:text-7xl lg:text-8xl">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
