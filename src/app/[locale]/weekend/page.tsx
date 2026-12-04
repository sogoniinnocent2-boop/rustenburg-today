import Link from "next/link";
import { formatMoney } from "@/lib/text";
import { localePath, t } from "@/lib/i18n";
import { PageIntro } from "@/components/chrome";
import { DestinationChips } from "@/components/ui/DestinationChips";
import { EmptyState } from "@/components/ui/EmptyState";
import { cityDiscovery } from "@/server/discover";
import { listRecords } from "@/server/city";
import { logPageView } from "@/server/store";

export const metadata = {
  title: "Weekend guide | Rustenburg Today",
  description: "Things to do this weekend from published events, offers, food and tourism — never invented.",
};

export default async function WeekendGuidePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  logPageView("/weekend", null);
  const city = cityDiscovery(null);
  const weekendStart = startOfWeekend();
  const weekendEnd = endOfWeekend();
  const weekendEvents = city.events.filter((event) => {
    const start = Date.parse(String(event.start_at || ""));
    return Number.isFinite(start) && start >= weekendStart && start <= weekendEnd;
  });
  const food = listRecords("food").slice(0, 4);
  const tourism = listRecords("tourism").slice(0, 4);
  const offers = city.deals.slice(0, 4);

  return (
    <div className="section-stage surface-dashboard space-y-6 p-4 md:p-6">
      <PageIntro
        locale={locale}
        kicker="Weekend"
        title="Rustenburg Today Weekend Guide"
        summary="A curated view of published events, offers, food and tourism for the coming weekend. Empty lanes mean nothing qualifying is published yet."
      />
      <DestinationChips
        locale={locale}
        links={[
          { href: "/calendar", label: t(locale, "nav.calendar") },
          { href: "/events", label: t(locale, "nav.events") },
          { href: "/tickets", label: t(locale, "nav.tickets") },
          { href: "/business", label: t(locale, "dept.business") },
          { href: "/opportunities", label: t(locale, "nav.opportunities") },
          { href: "/submit", label: t(locale, "nav.submissionCentre") },
        ]}
      />

      <div className="hub-lane-grid">
        <GuideLane
          locale={locale}
          title="Events this weekend"
          href="/calendar"
          empty="No published events fall in this weekend window yet."
          rows={weekendEvents.map((event) => ({
            id: String(event.id),
            title: String(event.title),
            meta: [event.venue, String(event.start_at || "").slice(0, 16).replace("T", " ")].filter(Boolean).join(" · "),
            href: `/events/${event.slug}`,
          }))}
        />
        <GuideLane
          locale={locale}
          title="Local offers"
          href="/deals"
          empty="No live published offers right now."
          rows={offers.map((deal) => ({
            id: String(deal.id),
            title: String(deal.title),
            meta: typeof deal.price_cents === "number" ? formatMoney(deal.price_cents) : deal.ends_at ? `Ends ${String(deal.ends_at).slice(0, 10)}` : undefined,
            href: `/deals/${deal.id}`,
          }))}
        />
        <GuideLane
          locale={locale}
          title="Food & lifestyle"
          href="/food"
          empty="No published food places yet."
          rows={food.map((place) => ({
            id: String(place.id),
            title: String(place.name || place.title || "Place"),
            meta: place.area_label ? String(place.area_label) : undefined,
            href: `/food/${place.id}`,
          }))}
        />
        <GuideLane
          locale={locale}
          title="Tourism"
          href="/tourism"
          empty="No published tourism listings yet."
          rows={tourism.map((place) => ({
            id: String(place.id),
            title: String(place.name || place.title || "Experience"),
            meta: place.area_label ? String(place.area_label) : undefined,
            href: `/tourism/${place.id}`,
          }))}
        />
      </div>

      <p className="text-sm text-muted">
        Editors can feature a stronger weekend package as content lands. Browse{" "}
        <Link className="font-semibold text-emerald" href={localePath(locale, "/events")}>{t(locale, "dept.events")}</Link>,{" "}
        <Link className="font-semibold text-emerald" href={localePath(locale, "/tickets")}>{t(locale, "nav.tickets")}</Link> and{" "}
        <Link className="font-semibold text-emerald" href={localePath(locale, "/business")}>{t(locale, "dept.business")}</Link>.
      </p>
    </div>
  );
}

function GuideLane({
  locale,
  title,
  href,
  empty,
  rows,
}: {
  locale: string;
  title: string;
  href: string;
  empty: string;
  rows: Array<{ id: string; title: string; meta?: string; href: string }>;
}) {
  return (
    <section className="hub-lane lift">
      <header className="hub-lane-head">
        <div>
          <h2>{title}</h2>
        </div>
        <Link href={localePath(locale, href)}>Open</Link>
      </header>
      {rows.length ? (
        <ul className="hub-lane-list">
          {rows.map((row) => (
            <li key={row.id}>
              <Link href={localePath(locale, row.href)}>{row.title}</Link>
              {row.meta ? <p>{row.meta}</p> : null}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState locale={locale} title={empty} createHref={href} createLabel="Browse" />
      )}
    </section>
  );
}

function startOfWeekend() {
  const now = new Date();
  const day = now.getDay(); // 0 Sun … 6 Sat
  const toFri = (5 - day + 7) % 7;
  const fri = new Date(now);
  fri.setHours(0, 0, 0, 0);
  fri.setDate(fri.getDate() + toFri);
  return fri.getTime();
}

function endOfWeekend() {
  const start = startOfWeekend();
  return start + 3 * 24 * 3600 * 1000 - 1; // Friday 00:00 → Sunday 23:59
}
