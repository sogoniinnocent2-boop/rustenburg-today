import Link from "next/link";
import { localePath } from "@/lib/i18n";
import { PageIntro } from "@/components/chrome";
import { listCareerPaths } from "@/server/education";
import { logPageView } from "@/server/store";
import { currentUser } from "@/server/session";

export default async function CareerExplorerPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const user = await currentUser();
  logPageView("/education/careers", user?.id ?? null);
  const careers = listCareerPaths();

  return (
    <div className="surface-news space-y-8 p-3 md:p-5">
      <PageIntro
        locale={locale}
        kicker="Education"
        title="Career explorer"
        summary="Original Rustenburg Today notes on common school-leaving paths in South Africa. Orientation only — not university admissions advice, not scraped listings, and not a guarantee of seats or funding."
      />
      <p className="text-sm">
        <Link className="font-semibold" href={localePath(locale, "/education")}>
          Back to education hub
        </Link>
        {" · "}
        <Link className="font-semibold" href={localePath(locale, "/jobs?kind=bursary")}>
          Published bursaries on Jobs
        </Link>
      </p>
      <p className="max-w-2xl text-sm text-muted">
        These cards are curated by Rustenburg Today for local orientation. They are not scraped from universities, SETAs or funders.
        We do not invent bursary amounts or closing dates here — open Jobs when a real bursary listing has been published.
      </p>
      <section className="space-y-4">
        {careers.map((career) => (
          <article key={career.slug} className="glass-card space-y-2 p-4">
            <h2 className="font-serif text-2xl">{career.title}</h2>
            <p className="text-sm">{career.summary}</p>
            <p className="text-sm text-muted">{career.nextSteps}</p>
          </article>
        ))}
      </section>
      <p className="text-sm text-muted">
        Looking for funding? Only published bursary vacancies appear on{" "}
        <Link className="font-semibold" href={localePath(locale, "/jobs?kind=bursary")}>
          /jobs?kind=bursary
        </Link>
        . Empty lists stay empty.
      </p>
    </div>
  );
}
