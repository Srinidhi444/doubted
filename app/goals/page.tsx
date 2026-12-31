import type { Metadata } from "next";
import Link from "next/link";
import { NavLink } from "@/components/nav-link";
import { BrowseList } from "@/components/browse-list";
import { CountryFilter } from "@/components/country-filter";
import { Message } from "@/components/message";
import { countryName, isCountry } from "@/lib/countries";
import { getDb } from "@/lib/db";
import { readVisitor } from "@/lib/http";
import { browseCountries, browseGoals, type BrowseSort } from "@/lib/service";

export const metadata: Metadata = { title: "Goals", robots: { index: false } };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

function href(sort: BrowseSort, country: string | null, page = 1) {
  const q = new URLSearchParams();
  if (sort === "voted") q.set("sort", "voted");
  if (country) q.set("country", country);
  if (page > 1) q.set("page", String(page));
  return q.size ? `/goals?${q}` : "/goals";
}

export default async function GoalsPage({ searchParams }: Props) {
  const params = await searchParams;
  const sort: BrowseSort = params.sort === "voted" ? "voted" : "new";
  const country = isCountry(params.country) ? params.country : null;
  const who = await readVisitor();
  const db = await getDb();
  const [{ goals, page, hasNext }, codes] = await Promise.all([
    browseGoals(db, who, { sort, country, page: Number(params.page) }),
    browseCountries(db),
  ]);
  if (codes.length === 0) {
    return (
      <Message title="No goals yet." action={<Link href="/" className="btn btn-solid">Post your goal</Link>}>
        Yours could be the first.
      </Message>
    );
  }
  const options = [...new Set(country ? [...codes, country] : codes)]
    .map((code) => ({ code, name: countryName(code) }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));

  return (
    <div className="rise flex flex-col gap-8">
      <h1 className="font-serif text-5xl leading-tight sm:text-6xl lg:text-7xl">Will they do it?</h1>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <nav aria-label="Sort goals" className="flex gap-6">
          {([["new", "New"], ["voted", "Most voted"]] as const).map(([key, label]) => (
            <NavLink
              key={key} href={href(key, country)} aria-current={sort === key ? "page" : undefined}
              className={`inline-flex min-h-11 items-center border-b-2 ${sort === key ? "border-accent" : "border-transparent text-muted hover:text-ink"}`}
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <CountryFilter
          value={country ?? ""}
          options={[{ href: href(sort, null), code: "", name: "All countries" },
            ...options.map((o) => ({ ...o, href: href(sort, o.code) }))]}
        />
      </div>

      {goals.length === 0 ? (
        <p className="border-y border-line py-8 leading-relaxed text-muted">
          {page > 1 ? "That's the end of the list. " : "No goals from here yet. "}
          <NavLink href={href(sort, page > 1 ? country : null)} className="link text-ink">
            {page > 1 ? "Back to the first page" : "See every country"}
          </NavLink>
        </p>
      ) : (
        <BrowseList key={href(sort, country, page)} goals={goals} />
      )}

      {goals.length > 0 && (page > 1 || hasNext) && (
        <nav aria-label="Pages" className="grid grid-cols-3 items-center">
          {page > 1 ? <NavLink href={href(sort, country, page - 1)} className="link justify-self-start">Previous</NavLink> : <span />}
          <span className="text-center text-sm text-muted">Page {page}</span>
          {hasNext && <NavLink href={href(sort, country, page + 1)} className="link justify-self-end">Next</NavLink>}
        </nav>
      )}
    </div>
  );
}
