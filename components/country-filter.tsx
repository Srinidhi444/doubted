"use client";
import { useRouter } from "next/navigation";

export function CountryFilter({
  value, options,
}: {
  value: string;
  options: { code: string; name: string; href: string }[];
}) {
  const router = useRouter();
  return (
    <div className="sm:w-56">
      <label htmlFor="filter" className="text-sm text-muted">Country</label>
      <select
        id="filter" className="field" value={value}
        onChange={(e) => router.push(options.find((o) => o.code === e.target.value)!.href)}
      >
        {options.map((o) => <option key={o.code} value={o.code}>{o.name}</option>)}
      </select>
    </div>
  );
}
