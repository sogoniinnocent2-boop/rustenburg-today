import Link from "next/link";
import { localePath } from "@/lib/i18n";
import { Field, HiddenLocale, Notice, PageIntro, button, control } from "@/components/chrome";
import { educationAction } from "@/server/actions";
import { memoryBoard, practiceSet } from "@/server/commercial";
import { anonymizeLearnerName, codingChallengeSet, educationGameLeaders, mathBattleRound, typingPrompt } from "@/server/education";
import { currentUser } from "@/server/session";

export default async function EducationGamesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string; points?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const user = await currentUser();
  const mathLeaders = educationGameLeaders("math_battle", Boolean(user?.isMinor));
  const spellingLeaders = educationGameLeaders("spelling", Boolean(user?.isMinor));
  const typingLeaders = educationGameLeaders("typing", Boolean(user?.isMinor));
  const codingLeaders = educationGameLeaders("coding", Boolean(user?.isMinor));
  const memoryLeaders = memoryBoard().map((row) => ({
    ...row,
    name: anonymizeLearnerName(row.name, Boolean(user?.isMinor)),
  }));
  const mathRound = mathBattleRound();
  const spelling = practiceSet("spelling");
  const coding = codingChallengeSet();
  const typingText = typingPrompt();
  const notice =
    query.notice === "score"
      ? `Score recorded${query.points ? `: ${query.points} points` : ""}.`
      : query.notice;

  return (
    <div className="surface-news space-y-8 p-3 md:p-5">
      <PageIntro
        locale={locale}
        kicker="Education"
        title="Practice games"
        summary="Short arithmetic, spelling, typing, coding, memory and geography practice. Scores are recorded on your account. Under-18 leaderboards show Learner instead of names."
      />
      <Notice error={query.error} notice={notice} />
      <p className="text-sm">
        <Link className="font-semibold" href={localePath(locale, "/education")}>
          Back to education hub
        </Link>
      </p>

      {user ? (
        <form action={educationAction} className="glass-card space-y-3 p-4">
          <HiddenLocale locale={locale} />
          <input type="hidden" name="intent" value="math" />
          <input type="hidden" name="return" value="/education/games" />
          <h2 className="font-serif text-2xl">Math battle</h2>
          {mathRound.map((item, index) => (
            <Field key={item.prompt} label={item.prompt}>
              <input name={`a${index}`} type="number" required className={control} />
            </Field>
          ))}
          <button className={button}>Record score</button>
        </form>
      ) : (
        <p className="text-sm">
          <Link className="font-semibold" href={localePath(locale, "/auth/sign-in?next=/education/games")}>
            Sign in
          </Link>{" "}
          to play.
        </p>
      )}

      {user && spelling.length ? (
        <form action={educationAction} className="glass-card space-y-3 p-4">
          <HiddenLocale locale={locale} />
          <input type="hidden" name="intent" value="spelling" />
          <input type="hidden" name="return" value="/education/games" />
          <h2 className="font-serif text-2xl">Spelling game</h2>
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
          <button className={button}>Record spelling score</button>
        </form>
      ) : null}

      {user ? (
        <form action={educationAction} className="glass-card space-y-3 p-4">
          <HiddenLocale locale={locale} />
          <input type="hidden" name="intent" value="typing" />
          <input type="hidden" name="return" value="/education/games" />
          <h2 className="font-serif text-2xl">Typing challenge</h2>
          <p className="text-sm text-muted">Type the prompt below as accurately as you can. The server scores character match and optional words-per-minute.</p>
          <p className="rounded-xl bg-black/5 p-3 text-sm dark:bg-white/10">{typingText}</p>
          <Field label="Your typing">
            <textarea name="typed" required rows={3} className={control} spellCheck={false} />
          </Field>
          <Field label="Seconds taken (optional)">
            <input name="seconds" type="number" min={1} max={3600} className={control} />
          </Field>
          <button className={button}>Record typing score</button>
        </form>
      ) : null}

      {user && coding.length ? (
        <form action={educationAction} className="glass-card space-y-3 p-4">
          <HiddenLocale locale={locale} />
          <input type="hidden" name="intent" value="coding" />
          <input type="hidden" name="return" value="/education/games" />
          <h2 className="font-serif text-2xl">Coding challenge</h2>
          <p className="text-sm text-muted">Original multiple-choice questions about variables and loops. The server grades your answers — this is practice, not a formal exam.</p>
          {coding.map((question, index) => (
            <fieldset key={question.id} className="space-y-1">
              <legend className="text-sm font-semibold">{question.prompt}</legend>
              {question.options.map((option, optionIndex) => (
                <label key={option} className="flex items-center gap-2 text-sm">
                  <input type="radio" name={`c${index}`} value={optionIndex} required />
                  {option}
                </label>
              ))}
            </fieldset>
          ))}
          <button className={button}>Record coding score</button>
        </form>
      ) : null}

      {user ? (
        <form action={educationAction} className="glass-card grid max-w-md gap-2 p-4">
          <HiddenLocale locale={locale} />
          <input type="hidden" name="intent" value="memory" />
          <input type="hidden" name="return" value="/education/games" />
          <h2 className="font-serif text-2xl">Memory round</h2>
          <p className="text-sm text-muted">After you finish a memory board elsewhere, enter the move count and seconds to record it here too.</p>
          <Field label="Moves">
            <input name="moves" type="number" min={6} max={80} required className={control} />
          </Field>
          <Field label="Seconds">
            <input name="seconds" type="number" min={1} max={3600} required className={control} />
          </Field>
          <button className={button}>Record memory round</button>
        </form>
      ) : null}

      <section className="glass-card space-y-2 p-4">
        <h2 className="font-serif text-2xl">Leaders</h2>
        {user?.isMinor ? <p className="text-xs text-muted">Names are shown as Learner for under-18 privacy. Messaging is not offered on this page.</p> : null}
        <h3 className="font-semibold">Math</h3>
        {mathLeaders.length ? mathLeaders.map((row, index) => <p key={`m-${index}`} className="text-sm">{row.name} · {row.score}</p>) : <p className="text-sm text-muted">No math scores yet.</p>}
        <h3 className="font-semibold">Spelling</h3>
        {spellingLeaders.length ? spellingLeaders.map((row, index) => <p key={`s-${index}`} className="text-sm">{row.name} · {row.score}</p>) : <p className="text-sm text-muted">No spelling scores yet.</p>}
        <h3 className="font-semibold">Typing</h3>
        {typingLeaders.length ? typingLeaders.map((row, index) => <p key={`t-${index}`} className="text-sm">{row.name} · {row.score}</p>) : <p className="text-sm text-muted">No typing scores yet.</p>}
        <h3 className="font-semibold">Coding</h3>
        {codingLeaders.length ? codingLeaders.map((row, index) => <p key={`c-${index}`} className="text-sm">{row.name} · {row.score}</p>) : <p className="text-sm text-muted">No coding scores yet.</p>}
        <h3 className="font-semibold">Memory</h3>
        {memoryLeaders.length ? memoryLeaders.map((row, index) => <p key={`mem-${index}`} className="text-sm">{row.name} · {row.moves} moves · {row.seconds}s</p>) : <p className="text-sm text-muted">No memory rounds yet.</p>}
      </section>
    </div>
  );
}
