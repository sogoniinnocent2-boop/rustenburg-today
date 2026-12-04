import Link from "next/link";
import { localePath, t } from "@/lib/i18n";
import { Notice, PageIntro, button } from "@/components/chrome";
import { EmptyState } from "@/components/ui/EmptyState";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { StatusPill } from "@/components/ui/StatusPill";
import { currentUser } from "@/server/session";
import { centreItemsForUser, listMySubmissions } from "@/server/submissions";
import { logPageView } from "@/server/store";

export const metadata = {
  title: "Submission centre · Rustenburg Today",
  description: "Submit news tips, events, businesses, jobs, property, marketplace listings and community information for review.",
};

export default async function SubmitCentrePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const user = await currentUser();
  logPageView("/submit", user?.id || null);
  const items = centreItemsForUser(user?.id || null);
  const mine = user ? listMySubmissions(user.id).slice(0, 5) : [];

  return (
    <div className="surface-dashboard space-y-8 p-4 md:p-6">
      <PageIntro
        locale={locale}
        kicker="Contribute"
        title="Submission centre"
        summary="Send genuine local information for review. Every public listing stays pending until an authorised editor or administrator publishes it — nothing is invented to fill the city."
      />
      <Notice error={query.error} notice={query.notice} />

      <div className="flex flex-wrap gap-2">
        {user ? (
          <>
            <Link className={button} href={localePath(locale, "/my/submissions")}>
              Track my submissions
            </Link>
            <Link className="rounded-full border px-3 py-1 text-sm" href={localePath(locale, "/account")}>
              Account
            </Link>
            <Link className="rounded-full border px-3 py-1 text-sm" href={localePath(locale, "/account?tab=overview")}>
              Request a role
            </Link>
          </>
        ) : (
          <Link className={button} href={localePath(locale, "/auth/sign-in?next=/submit")}>
            {t(locale, "signIn")} to submit
          </Link>
        )}
      </div>

      <SectionHeading
        title="What you can submit"
        as="h2"
        summary="Each type opens a dedicated form with the right fields. Forms that need a platform role stay locked until an administrator approves your role application."
      />

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {items.map((item) => (
          <article key={item.key} className="glass-card flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-serif text-xl">{item.title}</h3>
              <StatusPill tone={item.allowed ? "accent" : "warn"}>
                {item.allowed ? "Ready" : user ? "Role needed" : "Sign in"}
              </StatusPill>
            </div>
            <p className="text-sm text-muted">{item.summary}</p>
            {item.allowed ? (
              <Link className="mt-auto font-semibold text-emerald" href={localePath(locale, item.href)}>
                Open {item.key} form
              </Link>
            ) : (
              <p className="mt-auto text-sm text-muted">
                {user
                  ? `Request the ${item.roleHint || "required"} role from your account overview, then return here.`
                  : "Sign in first. Some categories also need an approved contributor role."}
              </p>
            )}
          </article>
        ))}
      </div>

      <section className="glass-card space-y-3 p-4">
        <SectionHeading
          title="Claim an existing business"
          as="h2"
          summary="If a directory listing already exists, open the business page and use Claim this business. Evidence is reviewed before ownership changes."
        />
        <Link className="font-semibold text-emerald" href={localePath(locale, "/business")}>
          Browse the business directory
        </Link>
      </section>

      {user ? (
        <section className="space-y-3">
          <SectionHeading title="Recent submissions" as="h2" summary="Live rows from your account — status comes from the database, not from the browser." />
          {mine.length ? (
            <ul className="space-y-2">
              {mine.map((row) => (
                <li key={`${row.kind}-${row.id}`} className="glass-card flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                  <span>
                    <span className="font-semibold">{row.title}</span>
                    <span className="text-muted"> · {row.kind}</span>
                  </span>
                  <StatusPill tone={row.lifecycle === "PUBLISHED" || row.lifecycle === "APPROVED" ? "accent" : row.lifecycle === "REJECTED" ? "warn" : "neutral"}>
                    {row.lifecycle}
                  </StatusPill>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState locale={locale} title="No submissions yet" hint="Choose a content type above. After you submit, status tracking appears here and under My submissions." />
          )}
          <Link className="font-semibold text-emerald" href={localePath(locale, "/my/submissions")}>
            Open full tracker
          </Link>
        </section>
      ) : null}
    </div>
  );
}
