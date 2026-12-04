import Link from "next/link";
import { notFound } from "next/navigation";
import { localePath } from "@/lib/i18n";
import { Field, HiddenLocale, Notice, PageIntro, button, control } from "@/components/chrome";
import { educationAction } from "@/server/actions";
import { getPublishedSchoolBySlug } from "@/server/education";
import { hasPermission } from "@/server/permissions";
import { currentUser } from "@/server/session";

export default async function SchoolDashboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale, slug } = await params;
  const query = await searchParams;
  const school = getPublishedSchoolBySlug(slug);
  if (!school) notFound();
  const user = await currentUser();
  const canEdit =
    Boolean(user) &&
    (String(school.owner_id) === user!.id || hasPermission(user!.id, "admin.access"));
  const returnPath = `/education/schools/${slug}`;

  return (
    <div className="space-y-6">
      <PageIntro
        locale={locale}
        kicker="Education"
        title={String(school.name)}
        summary={String(school.description)}
      />
      <Notice error={query.error} notice={query.notice === "saved" ? "Announcement saved." : query.notice} />
      <p className="text-sm">
        <Link className="font-semibold" href={localePath(locale, "/education")}>
          Back to education hub
        </Link>
      </p>
      <section className="glass-card space-y-2 p-4">
        <h2 className="font-serif text-2xl">Announcement</h2>
        {school.announcement ? (
          <p className="text-sm whitespace-pre-wrap">{String(school.announcement)}</p>
        ) : (
          <p className="text-sm text-muted">No announcement posted yet.</p>
        )}
        {school.contact_email ? <p className="text-xs text-muted">Contact: {String(school.contact_email)}</p> : null}
      </section>
      {canEdit ? (
        <form action={educationAction} className="glass-card grid max-w-xl gap-2 p-4">
          <HiddenLocale locale={locale} />
          <input type="hidden" name="intent" value="announcement" />
          <input type="hidden" name="school" value={String(school.id)} />
          <input type="hidden" name="return" value={returnPath} />
          <h3 className="font-semibold">Edit announcement</h3>
          <Field label="Announcement">
            <textarea name="announcement" defaultValue={String(school.announcement || "")} rows={5} className={control} />
          </Field>
          <button className={button}>Save announcement</button>
        </form>
      ) : null}
    </div>
  );
}
