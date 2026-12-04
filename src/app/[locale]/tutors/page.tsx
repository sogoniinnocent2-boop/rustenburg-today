import Link from "next/link";
import { localePath } from "@/lib/i18n";
import { Field, HiddenLocale, Notice, PageIntro, button, control } from "@/components/chrome";
import { educationAction } from "@/server/actions";
import { listBookableTutors } from "@/server/education";
import { publishedServices } from "@/server/studio";
import { currentUser } from "@/server/session";

export default async function TutorsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const user = await currentUser();
  const tutors = listBookableTutors();
  const schools = publishedServices("driving-school");

  return (
    <div className="space-y-6">
      <PageIntro
        locale={locale}
        kicker="Education"
        title="Tutors and driving schools"
        summary="Only published profiles are listed. Qualifications are not added by the platform. Core lessons and Elite Learner's Licence Practice stay free. Booking requests stay off accounts under 18."
      />
      <Notice error={query.error} notice={query.notice === "saved" ? "Booking request sent." : query.notice} />
      <section className="space-y-3">
        <h2 className="font-serif text-2xl">Tutors</h2>
        {tutors.length ? (
          tutors.map((item) => (
            <article key={String(item.id)} className="glass-card space-y-3 p-4">
              <div>
                <h3 className="font-semibold">{String(item.name)}</h3>
                <p className="text-sm">{String(item.description)}</p>
              </div>
              {user && !user.isMinor ? (
                <form action={educationAction} className="grid max-w-lg gap-2">
                  <HiddenLocale locale={locale} />
                  <input type="hidden" name="intent" value="tutor_book" />
                  <input type="hidden" name="tutor" value={String(item.owner_id)} />
                  <input type="hidden" name="return" value="/tutors" />
                  <Field label="Subject">
                    <input name="subject" required minLength={2} className={control} />
                  </Field>
                  <Field label="Mode">
                    <select name="mode" required className={control}>
                      <option value="online">Online</option>
                      <option value="in_person">In person</option>
                    </select>
                  </Field>
                  <Field label="Message">
                    <textarea name="message" required minLength={8} className={control} />
                  </Field>
                  <button className={button}>Request booking</button>
                </form>
              ) : user?.isMinor ? (
                <p className="text-xs text-muted">Booking requests are not offered on under-18 accounts.</p>
              ) : (
                <p className="text-sm">
                  <Link className="font-semibold" href={localePath(locale, "/auth/sign-in?next=/tutors")}>
                    Sign in
                  </Link>{" "}
                  to request a booking.
                </p>
              )}
            </article>
          ))
        ) : (
          <p className="text-sm">No tutor profile is published.</p>
        )}
      </section>
      <section className="space-y-2">
        <h2 className="font-serif text-2xl">Driving schools</h2>
        {schools.length ? (
          schools.map((item) => (
            <p key={String(item.id)} className="text-sm">
              {String(item.name)} · {String(item.description)}
            </p>
          ))
        ) : (
          <p className="text-sm">No driving school is published.</p>
        )}
      </section>
    </div>
  );
}
