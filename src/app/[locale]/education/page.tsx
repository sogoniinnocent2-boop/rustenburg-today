import Link from "next/link";
import { localePath } from "@/lib/i18n";
import { Field, HiddenLocale, Notice, PageIntro, button, control } from "@/components/chrome";
import { educationAction } from "@/server/actions";
import { practiceSet } from "@/server/commercial";
import {
  educationGameLeaders,
  listChallenges,
  listEducationCertificates,
  listPublishedSchools,
  mathBattleRound,
} from "@/server/education";
import { currentUser } from "@/server/session";
import { logPageView } from "@/server/store";

export default async function EducationPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string; points?: string; code?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const user = await currentUser();
  logPageView("/education", user?.id ?? null);
  const schools = listPublishedSchools();
  const challenges = listChallenges();
  const certificates = user ? listEducationCertificates(user.id) : [];
  const spelling = practiceSet("spelling");
  const mathRound = mathBattleRound();
  const leaders = educationGameLeaders("math_battle", Boolean(user?.isMinor));
  const notice =
    query.notice === "correct"
      ? "That answer is correct."
      : query.notice === "incorrect"
        ? "That answer does not match the practice key."
        : query.notice === "certificate"
          ? `Challenge complete. Certificate ${query.code || ""} issued.`
          : query.notice === "score"
            ? `Score recorded${query.points ? `: ${query.points} points` : ""}.`
            : query.notice;

  return (
    <div className="space-y-8">
      <PageIntro
        locale={locale}
        kicker="Education"
        title="Learn in Rustenburg"
        summary="Published school profiles, original Rustenburg Today practice challenges, and short games. These are practice tools — not official exams."
      />
      <Notice error={query.error} notice={notice} />
      <p className="text-sm">
        <Link className="font-semibold" href={localePath(locale, "/education/games")}>
          Open games desk
        </Link>
        {" · "}
        <Link className="font-semibold" href={localePath(locale, "/learners-licence")}>
          Elite Learner&apos;s Licence Practice
        </Link>
        {" · "}
        <Link className="font-semibold" href={localePath(locale, "/tutors")}>
          Tutors
        </Link>
      </p>

      <section className="space-y-3">
        <h2 className="font-serif text-2xl">Schools</h2>
        {schools.length ? (
          schools.map((school) => (
            <article key={String(school.id)} className="glass-card p-4">
              <h3 className="font-serif text-xl">
                <Link className="hover:underline" href={localePath(locale, `/education/schools/${String(school.slug)}`)}>
                  {String(school.name)}
                </Link>
              </h3>
              <p className="text-sm">{String(school.description)}</p>
            </article>
          ))
        ) : (
          <p className="text-sm text-muted">No published school profiles yet.</p>
        )}
        {user ? (
          <form action={educationAction} className="glass-card grid max-w-xl gap-2 p-4">
            <HiddenLocale locale={locale} />
            <input type="hidden" name="intent" value="school" />
            <input type="hidden" name="return" value="/education" />
            <h3 className="font-semibold">Register a school</h3>
            <Field label="School name">
              <input name="name" required className={control} />
            </Field>
            <Field label="Description">
              <textarea name="description" required minLength={12} className={control} />
            </Field>
            <Field label="Contact email">
              <input name="email" type="email" className={control} />
            </Field>
            <button className={button}>Submit school</button>
            <p className="text-xs text-muted">New schools stay pending until published.</p>
          </form>
        ) : (
          <p className="text-sm">
            <Link className="font-semibold" href={localePath(locale, "/auth/sign-in?next=/education")}>
              Sign in
            </Link>{" "}
            to register a school.
          </p>
        )}
      </section>

      {user ? (
        <section className="space-y-3">
          <h2 className="font-serif text-2xl">Your challenge certificates</h2>
          <p className="text-sm text-muted">
            Practice completion records only — not formal qualifications. Learner names stay anonymous for under-18 accounts.
          </p>
          {certificates.length ? (
            certificates.map((cert) => (
              <article key={cert.id} className="glass-card space-y-1 p-4">
                <p className="text-xs uppercase tracking-wide text-emerald">{cert.code}</p>
                <h3 className="font-serif text-xl">{cert.challenge_title}</h3>
                <p className="text-sm">
                  {cert.display_name} · {cert.created_at.slice(0, 10)}
                </p>
              </article>
            ))
          ) : (
            <p className="text-sm text-muted">No challenge certificates yet. Submit a correct challenge answer to earn one.</p>
          )}
        </section>
      ) : null}

      <section className="space-y-3">
        <h2 className="font-serif text-2xl">Challenges</h2>
        {challenges.map((challenge) => (
          <article key={String(challenge.id)} className="glass-card space-y-2 p-4">
            <p className="text-xs uppercase tracking-wide text-emerald">
              {String(challenge.subject)} · {String(challenge.cadence)}
              {challenge.grade_band ? ` · ${String(challenge.grade_band)}` : ""}
            </p>
            <h3 className="font-serif text-xl">{String(challenge.title)}</h3>
            <p className="text-sm">{String(challenge.prompt)}</p>
            {user ? (
              <form action={educationAction} className="flex flex-wrap gap-2">
                <HiddenLocale locale={locale} />
                <input type="hidden" name="intent" value="challenge" />
                <input type="hidden" name="challenge" value={String(challenge.id)} />
                <input type="hidden" name="return" value="/education" />
                <input name="answer" required placeholder="Your answer" className={control} />
                <button className={button}>Submit answer</button>
              </form>
            ) : null}
          </article>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="font-serif text-2xl">Quick games</h2>
        {user ? (
          <>
            <form action={educationAction} className="glass-card space-y-3 p-4">
              <HiddenLocale locale={locale} />
              <input type="hidden" name="intent" value="math" />
              <input type="hidden" name="return" value="/education" />
              <h3 className="font-semibold">Math battle</h3>
              {mathRound.map((item, index) => (
                <Field key={item.prompt} label={item.prompt}>
                  <input name={`a${index}`} type="number" required className={control} />
                </Field>
              ))}
              <button className={button}>Score math battle</button>
            </form>
            <form action={educationAction} className="glass-card space-y-3 p-4">
              <HiddenLocale locale={locale} />
              <input type="hidden" name="intent" value="spelling" />
              <input type="hidden" name="return" value="/education" />
              <h3 className="font-semibold">Spelling practice</h3>
              {spelling.map((question, index) => (
                <fieldset key={question.id} className="space-y-1">
                  <legend className="text-sm font-semibold">{question.prompt}</legend>
                  {question.options.map((option, optionIndex) => (
                    <label key={option} className="flex items-center gap-2 text-sm">
                      <input type="radio" name={`s${index}`} value={optionIndex} required />
                      {option}
                    </label>
                  ))}
                </fieldset>
              ))}
              <button className={button}>Score spelling</button>
              <Link className="text-sm font-semibold" href={localePath(locale, "/practice/spelling")}>
                Open full spelling track
              </Link>
            </form>
            <form action={educationAction} className="glass-card flex flex-wrap gap-2 p-4">
              <HiddenLocale locale={locale} />
              <input type="hidden" name="intent" value="geography" />
              <input type="hidden" name="challenge" value="challenge-geo-nw" />
              <input type="hidden" name="return" value="/education" />
              <h3 className="w-full font-semibold">Geography quiz</h3>
              <p className="w-full text-sm">Rustenburg is in which South African province?</p>
              <input name="answer" required placeholder="Province" className={control} />
              <button className={button}>Check</button>
            </form>
          </>
        ) : (
          <p className="text-sm">
            <Link className="font-semibold" href={localePath(locale, "/auth/sign-in?next=/education")}>
              Sign in
            </Link>{" "}
            to play and record scores.
          </p>
        )}
        <div className="glass-card space-y-2 p-4">
          <h3 className="font-semibold">Math battle leaders</h3>
          {user?.isMinor ? (
            <p className="text-xs text-muted">Learner names stay anonymous on under-18 accounts. Messaging CTAs are not shown here.</p>
          ) : null}
          {leaders.length ? (
            leaders.map((row, index) => (
              <p key={`${row.name}-${index}`} className="text-sm">
                {row.name} · {row.score}
              </p>
            ))
          ) : (
            <p className="text-sm text-muted">No scores yet.</p>
          )}
          {user?.isMinor ? null : (
            <p className="text-sm text-muted">For messages use your account settings — not this learning desk.</p>
          )}
        </div>
      </section>
    </div>
  );
}
