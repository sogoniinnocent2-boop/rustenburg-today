import Link from "next/link";
import { localePath, t } from "@/lib/i18n";
import { Notice, PageIntro } from "@/components/chrome";
import { EmptyState } from "@/components/ui/EmptyState";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { StatusPill } from "@/components/ui/StatusPill";
import { DestinationChips } from "@/components/ui/DestinationChips";
import { SearchBox } from "@/components/search-box";
import { liveCampaigns } from "@/server/commerce";
import { searchLibraryAction } from "@/server/actions";
import { searchPath, searchPlatform, rememberSearch, listSavedSearches } from "@/server/search";
import { currentUser } from "@/server/session";

export default async function SearchPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ q?: string; type?: string; error?: string; notice?: string }> }) {
  const { locale } = await params;
  const query = await searchParams;
  const q = query.q || "";
  const user = await currentUser();
  if (q) rememberSearch(user?.id || null, q);
  const found = q ? searchPlatform(q, { locale, types: query.type ? [query.type] : undefined }) : { items: [], total: 0 };
  const sponsored = q ? liveCampaigns("homepage-banner").filter((ad) => String(ad.title).toLowerCase().includes(q.toLowerCase())) : [];
  const saved = user ? listSavedSearches(user.id) : [];
  const filters = [
    ["", "All"],
    ["article", "News"],
    ["business", "Business"],
    ["product", "Marketplace"],
    ["property", "Property"],
    ["event", "Events"],
    ["job", "Jobs"],
  ] as const;
  const hubLinks = [
    { href: "/news", label: "News" },
    { href: "/business", label: "Business directory" },
    { href: "/marketplace", label: "Marketplace" },
    { href: "/property", label: "Property" },
    { href: "/events", label: "Events" },
    { href: "/jobs", label: "Jobs" },
    { href: "/submit", label: "Submission centre" },
  ];
  return (
    <div className="surface-news space-y-4 p-3 md:p-5">
      <PageIntro locale={locale} title={t(locale, "search")} summary={t(locale, "disclaimer.ask")} />
      <Notice error={query.error} notice={query.notice} />
      <SearchBox locale={locale} initial={q} />
      <nav className="section-toolbar flex flex-wrap gap-2" aria-label="Search filters">
        {filters.map(([type, label]) => {
          const params = new URLSearchParams();
          if (q) params.set("q", q);
          if (type) params.set("type", type);
          const qs = params.toString();
          const href = localePath(locale, qs ? `/search?${qs}` : "/search");
          const active = (query.type || "") === type;
          return (
            <Link
              key={label}
              href={href}
              className={`section-filter-chip ${active ? "is-active" : ""}`}
              aria-current={active ? "page" : undefined}
            >
              {label}
            </Link>
          );
        })}
      </nav>
      {user && q ? (
        <form action={searchLibraryAction} className="flex flex-wrap gap-2">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="q" value={q} />
          <button className="rounded-full border px-3 py-1 text-sm" name="intent" value="save">Save search</button>
          <button className="rounded-full border px-3 py-1 text-sm" name="intent" value="clear">Clear history</button>
        </form>
      ) : null}
      {saved.length ? (
        <ul className="flex flex-wrap gap-2 text-sm">
          {saved.map((item) => (
            <li key={String(item.id)}>
              <Link className="rounded-full border px-3 py-1" href={localePath(locale, `/search?q=${encodeURIComponent(String(item.query))}`)}>{String(item.query)}</Link>
            </li>
          ))}
        </ul>
      ) : null}
      {sponsored.length ? (
        <section aria-label={t(locale, "sponsored")} className="space-y-2">
          {sponsored.map((ad) => (
            <a key={String(ad.id)} className="glass-card block p-4" href={`/api/v1/ads/${ad.id}/click`}>
              <StatusPill tone="champagne">{t(locale, "sponsored")}</StatusPill>
              <span className="mt-2 block font-serif text-2xl">{String(ad.title)}</span>
            </a>
          ))}
        </section>
      ) : null}
      {!q ? (
        <EmptyState locale={locale} title="Search Rustenburg Today" hint="Find news, businesses, marketplace products, property, events and jobs. Results only include published records.">
          <DestinationChips locale={locale} links={hubLinks} />
        </EmptyState>
      ) : null}
      {q ? (
        <SectionHeading
          title={found.total ? `${found.total} result${found.total === 1 ? "" : "s"} for “${q}”` : `No matches for “${q}”`}
          as="h2"
          summary={
            found.total
              ? query.type
                ? `Filtered to ${filters.find(([type]) => type === query.type)?.[1] || query.type}.`
                : "Showing all published types."
              : "Try another spelling, clear the type filter, or browse a section below."
          }
        />
      ) : null}
      {q && !found.total ? (
        <EmptyState
          locale={locale}
          title="Nothing published matched"
          hint="Saved searches and filters never invent demo listings."
          createHref="/submit"
          createLabel={t(locale, "nav.submissionCentre")}
        >
          <DestinationChips locale={locale} links={hubLinks} />
        </EmptyState>
      ) : null}
      {found.items.length ? (
        <ul className="space-y-3">
          {found.items.map((item) => (
            <li key={`${item.entityType}-${item.entityId}-${item.language}`} className="glass-card lift p-4">
              <p className="text-xs uppercase text-emerald">{item.entityType === "wire" ? "News" : item.entityType} · {item.language}</p>
              <Link className="font-serif text-2xl" href={localePath(locale, searchPath(item))}>{item.title}</Link>
              <p className="text-sm text-muted">{item.body}</p>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
