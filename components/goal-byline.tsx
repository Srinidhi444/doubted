import type { Card } from "@/lib/service";

export function Byline({ goal }: { goal: Card }) {
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
      {goal.isExample && (
        <span className="rounded-sm border border-muted px-1.5 py-0.5 text-xs text-ink">Example</span>
      )}
      <span>
        {goal.firstName ? `${goal.firstName}, ` : ""}
        {goal.country}
      </span>
    </span>
  );
}
