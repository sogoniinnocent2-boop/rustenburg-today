import Link from "next/link";
import { localePath, t } from "@/lib/i18n";
import { Notice, PageIntro } from "@/components/chrome";
import { EmptyState } from "@/components/ui/EmptyState";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { StatusPill } from "@/components/ui/StatusPill";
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
  return (
    <div className="surface-news space-y-4 p-3 md:p-5">
      <PageIntro locale={locale} title={t(locale, "search")} summary={t(locale, "disclaimer.ask")} />
      <Notice error={query.error} notice={query.notice} />
      <SearchBox locale={locale} initial={q} />
      <div className="flex flex-wrap gap-2" aria-label="Search filters">
        {filters.map(([type, label]) => {
          const href = localePath(locale, type ? `/search?q=${encodeURIComponent(q)}&type=${type}` : `/search?q=${encodeURIComponent(q)}`);
          const active = (query.type || "") === type;
          return (
            <Link key={label} href={href} className={active ? "pointer-events-none" : undefined} aria-current={active ? "page" : undefined}>
              <StatusPill tone={active ? "brand" : "neutral"}>{label}</StatusPill>
            </Link>
          );
        })}
      </div>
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
        <EmptyState locale={locale} title="Search Rustenburg Today" hint="Find news, businesses, marketplace products, property, events and jobs. Results only include published records." />
      ) : null}
      {q ? (
        <SectionHeading
          title={found.total ? `${found.total} result${found.total === 1 ? "" : "s"}` : "No matches"}
          as="h2"
          summary={found.total ? undefined : t(locale, "ask.empty")}
        />
      ) : null}
      <ul className="space-y-3">
        {found.items.map((item) => (
          <li key={`${item.entityType}-${item.entityId}-${item.language}`} className="glass-card lift p-4">
            <p className="text-xs uppercase text-emerald">{item.entityType === "wire" ? "News" : item.entityType} · {item.language}</p>
            <Link className="font-serif text-2xl" href={localePath(locale, searchPath(item))}>{item.title}</Link>
            <p className="text-sm text-muted">{item.body}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
