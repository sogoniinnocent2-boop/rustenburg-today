import Link from "next/link";
import { localePath, t } from "@/lib/i18n";
import { PageIntro } from "@/components/chrome";
import { DestinationChips } from "@/components/ui/DestinationChips";
import { EmptyState } from "@/components/ui/EmptyState";
import { listCourses, listJobs, listRecords } from "@/server/city";
import { logPageView } from "@/server/store";

export const metadata = {
  title: "Opportunities | Rustenburg Today",
  description: "Jobs, learnerships, bursaries, youth opportunities and learning — published records only.",
};

export default async function OpportunitiesHubPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  logPageView("/opportunities", null);
  const jobs = listJobs().slice(0, 6);
  const bursaries = listJobs({ kind: "bursary" }).slice(0, 4);
  const learnerships = listJobs({ kind: "learnership" }).slice(0, 4);
  const internships = listJobs({ kind: "internship" }).slice(0, 4);
  const youth = listRecords("youth").slice(0, 4);
  const courses = listCourses().slice(0, 4);

  const lanes: Array<{
    title: string;
    href: string;
    hint: string;
    rows: Array<{ id: string; title: string; meta?: string; href: string }>;
    empty: string;
  }> = [
    {
      title: "Jobs",
      href: "/jobs",
      hint: "Published vacancies with real closing dates when provided.",
      rows: jobs.map((job) => ({
        id: String(job.id),
        title: String(job.title),
        meta: [job.job_type, job.closing_date].filter(Boolean).map(String).join(" · "),
        href: `/jobs/${job.id}`,
      })),
      empty: "No published jobs yet.",
    },
    {
      title: "Bursaries",
      href: "/jobs?kind=bursary",
      hint: "Only listings published as bursaries — amounts are never invented.",
      rows: bursaries.map((job) => ({
        id: String(job.id),
        title: String(job.title),
        meta: job.closing_date ? String(job.closing_date) : undefined,
        href: `/jobs/${job.id}`,
      })),
      empty: "No published bursary listings yet.",
    },
    {
      title: "Learnerships & internships",
      href: "/jobs",
      hint: "Combined from published learnership and internship kinds.",
      rows: [...learnerships, ...internships].slice(0, 6).map((job) => ({
        id: String(job.id),
        title: String(job.title),
        meta: String(job.job_type || ""),
        href: `/jobs/${job.id}`,
      })),
      empty: "No learnership or internship listings yet.",
    },
    {
      title: "Youth opportunities",
      href: "/youth",
      hint: "Published youth desk records.",
      rows: youth.map((item) => ({
        id: String(item.id),
        title: String(item.title || item.name || "Opportunity"),
        meta: item.closes_at ? String(item.closes_at) : undefined,
        href: `/youth/${item.id}`,
      })),
      empty: "No youth opportunities published yet.",
    },
    {
      title: "Learn",
      href: "/learn",
      hint: "Published courses on the Learn desk.",
      rows: courses.map((course) => ({
        id: String(course.id),
        title: String(course.title),
        meta: course.accredited ? "Accredited flag set by publisher" : "Informal / non-accredited listing",
        href: `/learn/${course.slug}`,
      })),
      empty: "No learn courses published yet.",
    },
  ];

  return (
    <div className="section-stage surface-dashboard space-y-6 p-4 md:p-6">
      <PageIntro
        locale={locale}
        kicker={t(locale, "home.opportunities")}
        title={t(locale, "home.opportunities")}
        summary="Jobs, bursaries, youth openings and learning in one place. Empty lanes stay empty until real records are published."
      />
      <DestinationChips
        locale={locale}
        links={[
          { href: "/jobs", label: "Jobs" },
          { href: "/jobs?kind=bursary", label: "Bursaries" },
          { href: "/learn", label: t(locale, "dept.learn") },
          { href: "/events", label: t(locale, "nav.events") },
          { href: "/calendar", label: t(locale, "nav.calendar") },
          { href: "/weekend", label: "Weekend guide" },
          { href: "/submit", label: t(locale, "nav.submissionCentre") },
        ]}
      />
      <div className="hub-lane-grid">
        {lanes.map((lane) => (
          <section key={lane.title} className="hub-lane lift">
            <header className="hub-lane-head">
              <div>
                <h2>{lane.title}</h2>
                <p>{lane.hint}</p>
              </div>
              <Link href={localePath(locale, lane.href)}>Open</Link>
            </header>
            {lane.rows.length ? (
              <ul className="hub-lane-list">
                {lane.rows.map((row) => (
                  <li key={row.id}>
                    <Link href={localePath(locale, row.href)}>{row.title}</Link>
                    {row.meta ? <p>{row.meta}</p> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState locale={locale} title={lane.empty} hint="Publish from the relevant desk when a genuine opportunity is ready." createHref={lane.href} createLabel="Browse desk" />
            )}
          </section>
        ))}
      </div>
      <p className="text-sm text-muted">
        Also see <Link className="font-semibold text-emerald" href={localePath(locale, "/education")}>Education</Link> and{" "}
        <Link className="font-semibold text-emerald" href={localePath(locale, "/calendar")}>Community calendar</Link>.
      </p>
    </div>
  );
}
