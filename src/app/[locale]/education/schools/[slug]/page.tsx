import Link from "next/link";
import { notFound } from "next/navigation";
import { localePath } from "@/lib/i18n";
import { Field, HiddenLocale, Notice, PageIntro, button, control } from "@/components/chrome";
import { educationAction } from "@/server/actions";
import {
  getMyHomeworkSubmission,
  getPublishedSchoolBySlug,
  listHomework,
  listHomeworkSubmissions,
} from "@/server/education";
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
  const homework = listHomework(String(school.id), user);
  const notice =
    query.notice === "saved"
      ? "Saved."
      : query.notice === "reviewed"
        ? "Submission reviewed."
        : query.notice;

  return (
    <div className="space-y-6">
      <PageIntro
        locale={locale}
        kicker="Education"
        title={String(school.name)}
        summary={String(school.description)}
      />
      <Notice error={query.error} notice={notice} />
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

      <section className="glass-card space-y-4 p-4">
        <h2 className="font-serif text-2xl">Homework</h2>
        <p className="text-sm text-muted">
          Review scores stay private between the school and each learner. They are not shown on public listings.
        </p>
        {canEdit ? (
          <form action={educationAction} className="grid max-w-xl gap-2 rounded-2xl bg-white/50 p-3">
            <HiddenLocale locale={locale} />
            <input type="hidden" name="intent" value="homework_create" />
            <input type="hidden" name="school" value={String(school.id)} />
            <input type="hidden" name="return" value={returnPath} />
            <h3 className="font-semibold">Create homework</h3>
            <Field label="Title">
              <input name="title" required className={control} />
            </Field>
            <Field label="Subject">
              <input name="subject" required className={control} />
            </Field>
            <Field label="Due (optional)">
              <input name="due" type="datetime-local" className={control} />
            </Field>
            <Field label="Instructions">
              <textarea name="body" required rows={4} className={control} />
            </Field>
            <Field label="Status">
              <select name="status" className={control} defaultValue="published">
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
            </Field>
            <button className={button}>Save homework</button>
          </form>
        ) : null}
        {homework.length ? (
          <ul className="space-y-4">
            {homework.map((item) => {
              const homeworkId = String(item.id);
              const mine = user ? getMyHomeworkSubmission(user, homeworkId) : null;
              const submissions = canEdit && user ? listHomeworkSubmissions(user, homeworkId) : [];
              return (
                <li key={homeworkId} className="space-y-2 rounded-2xl bg-white/60 p-3">
                  <p className="font-semibold">
                    {String(item.title)} · {String(item.subject)}
                    {item.status === "draft" ? " · draft" : ""}
                  </p>
                  {item.due_at ? <p className="text-xs text-muted">Due {String(item.due_at)}</p> : null}
                  <p className="text-sm whitespace-pre-wrap">{String(item.body)}</p>
                  {user && item.status === "published" ? (
                    <form action={educationAction} className="grid max-w-xl gap-2">
                      <HiddenLocale locale={locale} />
                      <input type="hidden" name="intent" value="homework_submit" />
                      <input type="hidden" name="homework" value={homeworkId} />
                      <input type="hidden" name="return" value={returnPath} />
                      <Field label="Your answer">
                        <textarea
                          name="answer"
                          required
                          rows={3}
                          className={control}
                          defaultValue={mine ? String(mine.answer) : ""}
                        />
                      </Field>
                      <button className={button}>{mine ? "Update submission" : "Submit homework"}</button>
                    </form>
                  ) : null}
                  {mine ? (
                    <p className="text-sm text-muted">
                      Your submission: {String(mine.status)}
                      {mine.status === "reviewed" && mine.score != null ? ` · your private score ${Number(mine.score)}` : ""}
                    </p>
                  ) : null}
                  {canEdit && submissions.length ? (
                    <div className="space-y-2 border-t border-black/5 pt-2">
                      <p className="text-sm font-semibold">Submissions (scores private)</p>
                      {submissions.map((submission) => (
                        <div key={String(submission.id)} className="rounded-xl bg-white/70 p-2 text-sm">
                          <p>
                            {String(submission.display_name)} · {String(submission.status)}
                            {submission.score != null ? ` · score ${Number(submission.score)}` : ""}
                          </p>
                          <p className="whitespace-pre-wrap text-muted">{String(submission.answer)}</p>
                          <form action={educationAction} className="mt-2 flex flex-wrap items-end gap-2">
                            <HiddenLocale locale={locale} />
                            <input type="hidden" name="intent" value="homework_review" />
                            <input type="hidden" name="submission" value={String(submission.id)} />
                            <input type="hidden" name="return" value={returnPath} />
                            <Field label="Score 0–100">
                              <input
                                name="score"
                                type="number"
                                min={0}
                                max={100}
                                required
                                defaultValue={submission.score != null ? Number(submission.score) : 0}
                                className={control}
                              />
                            </Field>
                            <button className={button}>Save review</button>
                          </form>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted">No homework posted yet.</p>
        )}
      </section>
    </div>
  );
}
