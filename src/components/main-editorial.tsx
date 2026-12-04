import Link from "next/link";
import { localePath, t } from "@/lib/i18n";
import { heroScenes } from "@/lib/hero-scenes";
import type { NewsStoryCard } from "@/server/newsedition";

const emptyScene = heroScenes[0];

export function MainEditorialStory({ locale, story }: { locale: string; story: NewsStoryCard | null }) {
  // Never render wires, demos, or invented copy in the homepage main editorial slot.
  if (!story || !story.original || story.external) {
    return (
      <section className="main-editorial is-empty" aria-label={t(locale, "home.mainEditorial")}>
        <div className="main-editorial-stage">
          <img className="main-editorial-atmosphere" src={emptyScene.src} alt="" />
          <div className="main-editorial-veil" aria-hidden="true" />
          <div className="main-editorial-empty-copy">
            <p className="main-editorial-kicker">{t(locale, "home.mainEditorialKicker")}</p>
            <h2 className="main-editorial-title">{t(locale, "home.mainEditorial")}</h2>
            <p className="main-editorial-lead">{t(locale, "home.mainEditorialEmpty")}</p>
            <p className="main-editorial-hint">{t(locale, "home.mainEditorialEmptyHint")}</p>
            <div className="main-editorial-actions">
              <Link className="main-editorial-cta" href={localePath(locale, "/news")}>
                {t(locale, "home.openNewsroom")}
              </Link>
            </div>
            <p className="main-editorial-credit">{emptyScene.credit}</p>
          </div>
        </div>
      </section>
    );
  }

  const href = localePath(locale, story.href.startsWith("/") ? story.href : `/news/${story.href}`);
  const meta = [
    story.category,
    story.author,
    story.region,
    story.published ? story.published.slice(0, 16).replace("T", " ") : null,
  ].filter(Boolean);

  return (
    <section className="main-editorial is-live" aria-label={t(locale, "home.mainEditorial")}>
      <p className="main-editorial-kicker">{t(locale, "home.mainEditorialKicker")}</p>
      <div className={`main-editorial-grid${story.image ? "" : " no-image"}`}>
        {story.image ? (
          <Link href={href} className="main-editorial-media">
            <img src={story.image} alt="" />
          </Link>
        ) : null}
        <div className="main-editorial-copy">
          <p className="news-kicker">{meta.join(" · ")}</p>
          <h2 className="main-editorial-headline">
            <Link href={href}>{story.headline}</Link>
          </h2>
          {story.summary ? <p className="story-summary">{story.summary}</p> : null}
          <p className="main-editorial-source">Rustenburg Today · {story.source}</p>
          <Link className="main-editorial-cta is-solid" href={href}>
            {t(locale, "home.readFullStory")}
          </Link>
        </div>
      </div>
    </section>
  );
}
