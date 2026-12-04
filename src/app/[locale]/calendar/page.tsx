import Link from "next/link";
import { localePath, t } from "@/lib/i18n";
import { PageIntro } from "@/components/chrome";
import { DestinationChips } from "@/components/ui/DestinationChips";
import { EmptyState } from "@/components/ui/EmptyState";
import { listEvents } from "@/server/city";
import { logPageView } from "@/server/store";

export const metadata = {
  title: "Community calendar | Rustenburg Today",
  description: "Upcoming published events for Rustenburg and surrounds — no invented dates.",
};

export default async function CommunityCalendarPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  logPageView("/calendar", null);
  const now = Date.now();
  const events = listEvents()
    .filter((event) => {
      const start = Date.parse(String(event.start_at || ""));
      return Number.isFinite(start) && start >= now - 6 * 3600 * 1000;
    })
    .sort((a, b) => Date.parse(String(a.start_at)) - Date.parse(String(b.start_at)));

  const byDay = new Map<string, typeof events>();
  for (const event of events) {
    const day = String(event.start_at || "").slice(0, 10);
    const bucket = byDay.get(day) || [];
    bucket.push(event);
    byDay.set(day, bucket);
  }

  return (
    <div className="section-stage surface-dashboard space-y-6 p-4 md:p-6">
      <PageIntro
        locale={locale}
        kicker={t(locale, "dept.events")}
        title="Community calendar"
        summary="Published events only. Workshops, concerts, community meetings and training appear here when organisers publish them."
      />
      <DestinationChips
        locale={locale}
        links={[
          { href: "/events", label: t(locale, "nav.events") },
          { href: "/tickets", label: t(locale, "nav.tickets") },
          { href: "/weekend", label: "Weekend guide" },
          { href: "/opportunities", label: t(locale, "nav.opportunities") },
          { href: "/submit", label: t(locale, "nav.submissionCentre") },
        ]}
      />
      <div className="flex flex-wrap gap-2 text-sm">
        <Link className="rounded-full bg-emerald px-4 py-2 font-semibold text-white" href={localePath(locale, "/events/new")}>
          Create an event
        </Link>
        <Link className="rounded-full border border-black/10 px-4 py-2 font-semibold" href={localePath(locale, "/events")}>
          All events
        </Link>
      </div>

      {byDay.size ? (
        <div className="calendar-day-stack">
          {[...byDay.entries()].map(([day, rows]) => (
            <section key={day} className="calendar-day lift">
              <h2>{formatDay(day, locale)}</h2>
              <ul>
                {rows.map((event) => (
                  <li key={String(event.id)}>
                    <Link href={localePath(locale, `/events/${event.slug}`)}>
                      <span className="calendar-time">{formatTime(String(event.start_at), locale)}</span>
                      <span className="calendar-title">{String(event.title)}</span>
                      {event.venue ? <span className="calendar-venue">{String(event.venue)}</span> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <EmptyState
          locale={locale}
          title="No upcoming published events"
          hint="The calendar stays empty until organisers publish real events with dates."
          createHref="/events/new"
          createLabel="Create an event"
        >
          <p className="mt-4 flex flex-wrap justify-center gap-2">
            <Link className="section-filter-chip" href={localePath(locale, "/weekend")}>
              Weekend guide
            </Link>
            <Link className="section-filter-chip" href={localePath(locale, "/submit")}>
              {t(locale, "nav.submissionCentre")}
            </Link>
          </p>
        </EmptyState>
      )}
    </div>
  );
}

function formatDay(day: string, locale: string) {
  const date = new Date(`${day}T12:00:00`);
  if (!Number.isFinite(date.getTime())) return day;
  const tag = locale === "af" ? "af-ZA" : "en-GB";
  return new Intl.DateTimeFormat(tag, { timeZone: "Africa/Johannesburg", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(date);
}

function formatTime(iso: string, locale: string) {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  const tag = locale === "af" ? "af-ZA" : "en-GB";
  return new Intl.DateTimeFormat(tag, { timeZone: "Africa/Johannesburg", hour: "2-digit", minute: "2-digit" }).format(date);
}
