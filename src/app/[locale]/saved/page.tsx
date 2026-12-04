import Link from "next/link";
import { localePath, t } from "@/lib/i18n";
import { PageIntro } from "@/components/chrome";
import { EmptyState } from "@/components/ui/EmptyState";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { StatusPill } from "@/components/ui/StatusPill";
import { namedBookmarks } from "@/server/engage";
import { currentUser } from "@/server/session";

export const metadata = { robots: { index: false, follow: false } };

export default async function SavedPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const user = await currentUser();
  if (!user) {
    return (
      <div className="surface-dashboard space-y-4 p-4 md:p-6">
        <PageIntro locale={locale} kicker={t(locale, "saved")} title={t(locale, "saved")} summary="Sign in to keep articles, jobs, events and listings in one place." />
        <EmptyState
          locale={locale}
          title="Sign in to see saved items"
          hint="Bookmarks stay on your account — nothing is stored until you sign in."
          createHref="/auth/sign-in?next=/saved"
          createLabel={t(locale, "signIn")}
        />
      </div>
    );
  }

  const items = namedBookmarks(user.id);
  return (
    <div className="surface-dashboard space-y-6 p-4 md:p-6">
      <PageIntro
        locale={locale}
        kicker={t(locale, "hub.mine")}
        title={t(locale, "saved")}
        summary="Items you bookmarked on Rustenburg Today. Counts come from your bookmarks table only."
      />
      <SectionHeading
        title={`${items.length} saved`}
        as="h2"
        summary={items.length ? "Open a bookmark to return to the live page." : undefined}
      />
      {items.length ? (
        <ul className="divide-y divide-black/10 dark:divide-white/10">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-baseline gap-3 py-3 text-sm">
              <StatusPill tone="champagne">{item.type}</StatusPill>
              {item.href ? (
                <Link className="font-serif text-2xl text-forest dark:text-cloud" href={localePath(locale, item.href)}>
                  {item.title}
                </Link>
              ) : (
                <p className="font-serif text-2xl text-muted">{item.title}</p>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          locale={locale}
          title="Nothing saved yet"
          hint="Use Save on a published story, job, event or listing. This list stays empty until you bookmark something."
          createHref="/news"
          createLabel="Browse news"
        />
      )}
      <p className="text-sm">
        <Link className="font-semibold text-emerald" href={localePath(locale, "/my")}>
          {t(locale, "hub.mine")}
        </Link>
      </p>
    </div>
  );
}
