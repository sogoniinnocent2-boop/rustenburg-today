import Link from "next/link";
import { notFound } from "next/navigation";
import { localePath, t } from "@/lib/i18n";
import { sectionBySlug } from "@/lib/sections";
import { videoEmbed } from "@/lib/text";
import { ArticleReactions } from "@/components/article-reactions";
import { Field, HiddenLocale, Money, Notice, PageIntro, Prose, When, button, control } from "@/components/chrome";
import { EmptyState } from "@/components/ui/EmptyState";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { StatusPill } from "@/components/ui/StatusPill";
import { articleReactions, getArticle, listArticleComments, newsCategories, relatedStories, rememberView } from "@/server/editorial";
import { newsItemBySlug, openNow } from "@/server/citydesk";
import { Still } from "@/components/still";
import { ShareLink } from "@/components/share";
import { getPost } from "@/server/community";
import { getPodcast, getVideo } from "@/server/media";
import { getBusiness, getProduct, listPublishedDealsForBusiness, openClaimForBusiness } from "@/server/commerce";
import { getCourse, getCreatorPost, getRecord, listEvents, listFixtures, listMenu, listPlayers, moduleKeyForSection, publicQuiz } from "@/server/city";
import { get, all } from "@/server/db";
import { storyIsFollowed } from "@/server/alerts";
import { currentUser } from "@/server/session";
import { applyAction, attendAction, bookmarkAction, cartAction, certificateAction, claimBusinessAction, commentAction, deskAction, enrolAction, enquiryAction, lessonAction, orderAction, quizAction, reactionAction, reportAction, simpleAction, propertyVisitAction, cityDeskAction, topicAction, translationAction, storyAction, ticketOrderAction, voteAction } from "@/server/actions";

function TrackStory({ locale, kind, id, back, on }: { locale: string; kind: string; id: string; back: string; on: boolean }) {
  return (
    <form action={storyAction}>
      <HiddenLocale locale={locale} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="return" value={back} />
      <button className={button}><span className="pulse-lamp is-live" aria-hidden="true" />{on ? "Tracking" : "Track this story"}</button>
    </form>
  );
}

export default async function DetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; section: string; slug: string }>;
  searchParams: Promise<{ error?: string; notice?: string; page?: string; department?: string; category?: string; display?: string }>;
}) {
  const { locale, section, slug } = await params;
  const query = await searchParams;
  const meta = sectionBySlug(section);
  if (!meta) notFound();
  const user = await currentUser();
  if (section === "news") {
    if (slug === "official") {
      const page = Number(query.page || "1") || 1;
      const { listOfficialStories } = await import("@/server/newsedition");
      const { OfficialStories } = await import("@/components/official-stories");
      const { NewsSubscribe } = await import("@/components/news-subscribe");
      const { NEWS_PUBLISHING_DEPARTMENTS } = await import("@/lib/news-display");
      const categories = newsCategories();
      const display = query.display === "headline" || query.display === "body" ? query.display : undefined;
      const official = listOfficialStories({
        page,
        limit: 12,
        department: query.department,
        category: query.category,
        displayType: display,
      });
      const filterQs = new URLSearchParams();
      if (query.department) filterQs.set("department", query.department);
      if (query.category) filterQs.set("category", query.category);
      if (display) filterQs.set("display", display);
      const filterSuffix = filterQs.toString() ? `&${filterQs.toString()}` : "";
      return (
        <div className="space-y-8">
          <PageIntro locale={locale} title={t(locale, "home.latestOfficial")} summary={t(locale, "home.officialIntro")} />
          <NewsSubscribe locale={locale} userId={user?.id} />
          <form className="official-filters" method="get" action={localePath(locale, "/news/official")}>
            <label>
              <span>{t(locale, "home.officialFilterDepartment")}</span>
              <select name="department" defaultValue={query.department || ""} className={control}>
                <option value="">{t(locale, "home.officialAllDepartments")}</option>
                {NEWS_PUBLISHING_DEPARTMENTS.map((item) => (
                  <option key={item.slug} value={item.slug}>{item.label}</option>
                ))}
              </select>
            </label>
            <label>
              <span>{t(locale, "home.officialFilterCategory")}</span>
              <select name="category" defaultValue={query.category || ""} className={control}>
                <option value="">{t(locale, "home.officialAllCategories")}</option>
                {categories.map((item) => (
                  <option key={item.slug} value={item.slug}>{item.name}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Display type</span>
              <select name="display" defaultValue={display || ""} className={control}>
                <option value="">Headline and body</option>
                <option value="headline">Headline News</option>
                <option value="body">Body News</option>
              </select>
            </label>
            <button className={button}>{t(locale, "search")}</button>
          </form>
          <OfficialStories locale={locale} stories={official.items} total={official.total} variant={display === "headline" ? "headline" : "official"} />
          {official.total > page * 12 ? (
            <p>
              <Link className={button} href={`${localePath(locale, "/news/official")}?page=${page + 1}${filterSuffix}${display ? `&display=${display}` : ""}`}>
                {t(locale, "home.loadMore")}
              </Link>
            </p>
          ) : null}
        </div>
      );
    }
    const { editorialBySlug } = await import("@/lib/editorial-categories");
    const editorial = editorialBySlug(slug);
    if (editorial) {
      const page = Number(query.page || "1") || 1;
      const { EditorialCategoryView } = await import("@/components/newsroom");
      return <EditorialCategoryView locale={locale} slug={slug} page={page} />;
    }
    const category = newsCategories().find((item) => item.slug === slug);
    if (category) {
      const { listArticles } = await import("@/server/editorial");
      const news = listArticles({ locale, category: slug });
      return (
        <div>
          <PageIntro locale={locale} title={category.name} summary={t(locale, "sum.news")} />
          {news.items.length ? (
            news.items.map((story) => (
              <p key={story.id} className="mb-3">
                <Link className="font-serif text-2xl" href={localePath(locale, `/news/${story.slug}`)}>
                  {story.title}
                </Link>
              </p>
            ))
          ) : (
            <p className="text-sm">No published story is filed under {category.name} yet.</p>
          )}
        </div>
      );
    }
    const article = getArticle(slug, locale);
    if (!article) {
      const wire = newsItemBySlug(slug);
      if (!wire) notFound();
      return (
        <article>
          <PageIntro locale={locale} kicker={String(wire.story_kind)} title={String(wire.headline)} summary={String(wire.summary)} />
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#1d4e89]">External publisher · not original Rustenburg Today journalism</p>
          <p className="text-sm">{String(wire.publisher)}{wire.author_name ? ` · ${wire.author_name}` : ""}{wire.original_published_at ? ` · ${String(wire.original_published_at).slice(0, 10)}` : ""}{wire.region ? ` · ${String(wire.region)}` : ""}</p>
          <p className="mt-2 text-sm">Rights: {String(wire.rights_status)}. This page stores a headline and a short permitted summary. It is not a republication of the original article, so it does not estimate a reading time.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            {wire.canonical_url ? <a className={button} href={String(wire.canonical_url)} rel="noopener noreferrer">Open the original report</a> : null}
            <ShareLink className={button} title={String(wire.headline)} url={String(wire.canonical_url || localePath(locale, `/news/${slug}`))} />
            {user ? <TrackStory locale={locale} kind="news" id={String(wire.id)} back={localePath(locale, `/news/${slug}`)} on={storyIsFollowed(user.id, "news", String(wire.id))} /> : null}
          </div>
          <Related locale={locale} category={String(wire.category_slug || "")} newsId={String(wire.id)} />
          {wire.correction_note ? <p className="mt-4 rounded-2xl bg-gold/20 p-4 text-sm">{String(wire.correction_note)}</p> : null}
        </article>
      );
    }
    const comments = listArticleComments(article.id);
    const reactions = articleReactions(article.id, user?.id);
    const articleBack = localePath(locale, `/news/${article.slug}`);
    rememberView(article.slug, user?.id || null);
    return (
      <article>
        <Notice error={query.error} notice={query.notice} />
        <PageIntro locale={locale} kicker={article.category} title={article.title} summary={article.excerpt} />
        <p className="mb-4 text-xs font-semibold uppercase tracking-[0.14em] text-emerald">Original Rustenburg Today reporting</p>
        {article.demo ? <p className="mb-4 text-sm font-semibold uppercase text-emerald">{t(locale, "demo")}</p> : null}
        {article.fallback ? <p className="mb-4 text-sm">{t(locale, "fallback.language")}</p> : null}
        {article.image ? <img src={article.image} alt="" className="mb-4 max-h-[28rem] w-full rounded-3xl object-cover" /> : null}
        {article.video && (article.video.startsWith("https://www.youtube-nocookie.com/embed/") || article.video.startsWith("https://player.vimeo.com/video/")) ? (
          <iframe className="mb-4 aspect-video w-full rounded-3xl" src={article.video} title={article.title} allowFullScreen />
        ) : null}
        <Prose text={article.body} />
        <p className="mt-6 text-sm text-muted">{article.author} · {article.readingMinutes} min, counted from this article · <When locale={locale} value={article.publishedAt} /></p>
        {article.sources.length ? <ul className="mt-4 text-sm">{article.sources.map((source) => <li key={source.source_name}>{source.source_name}{source.source_url ? <> · <a href={source.source_url} rel="noopener noreferrer">Source link</a></> : null}</li>)}</ul> : null}
        {article.corrections.map((item) => <p key={item.created_at} className="mt-4 rounded-2xl bg-gold/20 p-4 text-sm"><strong>Correction.</strong> {item.note}</p>)}
        <ArticleReactions
          locale={locale}
          articleId={article.id}
          back={articleBack}
          signedIn={Boolean(user)}
          mine={reactions.mine}
          total={reactions.total}
          counts={reactions.counts}
        />
        <div className="mt-6 flex flex-wrap gap-3">
          <ShareLink className={button} title={article.title} url={articleBack} />
          {user ? <form action={bookmarkAction}><HiddenLocale locale={locale} /><input type="hidden" name="type" value="article" /><input type="hidden" name="id" value={article.id} /><input type="hidden" name="return" value={articleBack} /><button className={button}>{t(locale, "bookmark")}</button></form> : null}
          {user ? <TrackStory locale={locale} kind="article" id={article.id} back={articleBack} on={storyIsFollowed(user.id, "article", article.id)} /> : null}
          {user ? <form action={topicAction}><HiddenLocale locale={locale} /><input type="hidden" name="category" value={article.categorySlug} /><input type="hidden" name="return" value={articleBack} /><button className={button}>Follow {article.category}</button></form> : null}
        </div>
        <Related locale={locale} category={article.categorySlug} articleId={article.id} />
        {user && (user.roles.includes("editor") || user.roles.includes("administrator")) ? (
          <form action={cityDeskAction} className="mt-4 flex flex-wrap gap-2">
            <HiddenLocale locale={locale} />
            <input type="hidden" name="intent" value="article-breaking" />
            <input type="hidden" name="id" value={article.id} />
            <input type="hidden" name="return" value={articleBack} />
            <button name="breaking" value="1" className={button}>Mark breaking</button>
            <button name="breaking" value="0" className={button}>Clear breaking</button>
          </form>
        ) : null}
        {user && (user.roles.includes("editor") || user.roles.includes("administrator")) ? <TranslationDesk locale={locale} articleId={article.id} back={localePath(locale, `/news/${article.slug}`)} /> : null}
        <CommentBox locale={locale} kind="article" id={article.id} back={localePath(locale, `/news/${article.slug}`)} user={Boolean(user)} />
        <ul className="mt-6 space-y-3">{comments.map((comment) => <li key={comment.id} className="rounded-2xl bg-white p-4 dark:bg-white/5"><strong>{comment.display_name}</strong><p>{comment.body}</p></li>)}</ul>
        <ReportBox locale={locale} type="article" id={article.id} back={localePath(locale, `/news/${article.slug}`)} user={Boolean(user)} />
      </article>
    );
  }
  if (section === "community") {
    const post = getPost(slug, user?.id);
    if (!post) notFound();
    const poll = post.poll as { options: Array<{ id: string; text: string; votes: number }>; voted: string | null } | null;
    const media = (post.media as Array<{ media_url: string; media_type: string; alt_text: string | null }>) || [];
    const tags = (post.tags as string[]) || [];
    const back = localePath(locale, `/community/${slug}`);
    return (
      <article>
        <PageIntro locale={locale} title={String(post.display_name)} summary={String(post.post_type)} />
        {media.filter((item) => item.media_type === "image").map((item) => <img key={item.media_url} className="mb-4 max-h-96 w-full rounded-3xl object-cover" src={item.media_url} alt={item.alt_text || ""} />)}
        {media.filter((item) => item.media_type === "embed" && (item.media_url.startsWith("https://www.youtube-nocookie.com/embed/") || item.media_url.startsWith("https://player.vimeo.com/video/"))).map((item) => <iframe key={item.media_url} className="mb-4 aspect-video w-full rounded-3xl" src={item.media_url} title="Embedded video" allowFullScreen />)}
        <Prose text={String(post.body)} />
        {tags.length ? <p className="mt-3 text-sm">{tags.map((tag) => <Link key={tag} className="mr-2 font-semibold" href={localePath(locale, `/topics/${tag}`)}>#{tag}</Link>)}</p> : null}
        {poll ? <ul className="mt-4 space-y-2">{poll.options.map((option) => <li key={option.id} className="flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 dark:bg-white/5"><span>{option.text}</span><span className="text-sm">{option.votes}</span>{user && !poll.voted ? <form action={voteAction}><HiddenLocale locale={locale} /><input type="hidden" name="option" value={option.id} /><input type="hidden" name="return" value={back} /><button className={button}>Vote</button></form> : poll.voted === option.id ? <span className="text-sm font-semibold">Your vote</span> : null}</li>)}</ul> : null}
        {user ? <div className="mt-4 flex flex-wrap gap-2">{(["like", "useful", "support"] as const).map((kind) => { const mine = post.reaction === kind; const count = Number((post.reactionCounts as Record<string, number> | undefined)?.[kind] || 0); const label = mine ? (kind === "like" ? "Liked" : kind === "useful" ? "Marked useful" : "Supported") : (kind === "like" ? "Like" : kind === "useful" ? "Useful" : "Support"); return <form key={kind} action={reactionAction}><HiddenLocale locale={locale} /><input type="hidden" name="id" value={slug} /><input type="hidden" name="return" value={back} /><button className={button} name="reaction" value={kind} aria-pressed={mine}>{label}{count ? ` · ${count}` : ""}</button></form>; })}</div> : null}
        <CommentBox locale={locale} kind="post" id={slug} back={back} user={Boolean(user)} />
        <ul className="mt-4 space-y-2">{(post.comments as Array<{ id: string; parent_id: string | null; body: string; display_name: string }>).map((comment) => <li key={comment.id} className="rounded-2xl bg-white p-3 dark:bg-white/5">{comment.parent_id ? <span className="text-xs uppercase">Reply</span> : null}<p><strong>{comment.display_name}</strong> {comment.body}</p>{user ? <form action={commentAction} className="mt-2 flex gap-2"><HiddenLocale locale={locale} /><input type="hidden" name="kind" value="post" /><input type="hidden" name="id" value={slug} /><input type="hidden" name="parent" value={comment.id} /><input type="hidden" name="return" value={back} /><input name="body" required className={control} placeholder="Reply" /><button className={button}>Reply</button></form> : null}</li>)}</ul>
        <ReportBox locale={locale} type="post" id={String(post.id)} back={back} user={Boolean(user)} />
      </article>
    );
  }
  if (section === "podcasts") {
    const show = getPodcast(slug);
    if (!show) notFound();
    const episodes = show.episodes as Array<Record<string, unknown>>;
    return <div><PageIntro locale={locale} title={String(show.title)} summary={String(show.description)} />{show.is_demo ? <p className="mb-4 text-sm font-semibold uppercase">{t(locale, "demo")}</p> : null}{episodes.map((episode) => <article key={String(episode.id)} className="mb-4 rounded-3xl bg-white p-5 dark:bg-white/5"><h2 className="font-serif text-2xl">{String(episode.title)}</h2><p className="my-2 text-sm">{String(episode.description)}</p>{episode.audio_url ? <audio controls src={String(episode.audio_url)} className="w-full" /> : null}{episode.transcript ? <p className="mt-3 text-sm text-muted">{String(episode.transcript)}</p> : null}</article>)}</div>;
  }
  if (section === "tv") {
    const video = getVideo(slug);
    if (!video?.embed) notFound();
    const embed = videoEmbed(String(video.video_provider), String(video.video_provider_id));
    return <div><PageIntro locale={locale} title={String(video.title)} summary={String(video.description)} />{embed ? <iframe className="aspect-video w-full rounded-3xl" src={embed} title={String(video.title)} allowFullScreen /> : null}</div>;
  }
  if (section === "business") {
    const business = getBusiness(slug);
    if (!business) notFound();
    const latitude = Number(business.latitude);
    const longitude = Number(business.longitude);
    const mapped = Number.isFinite(latitude) && Number.isFinite(longitude) && (latitude !== 0 || longitude !== 0);
    const verified = business.verification_status === "verified";
    const hours = (business.hours as Array<{ weekday: number; opening_time: string; closing_time: string }>) || [];
    const images = (business.images as Array<{ image_url: string }>) || [];
    const reviews = (business.reviews as Array<{ rating: number; body: string; display_name: string; created_at: string }>) || [];
    const deals = listPublishedDealsForBusiness(String(business.id));
    const phone = String(business.phone || "").trim();
    const email = String(business.email || "").trim();
    const websiteRaw = String(business.website || "").trim();
    const website = websiteRaw && !/^https?:\/\//i.test(websiteRaw) ? `https://${websiteRaw}` : websiteRaw;
    const address = String(business.address || "").trim();
    const placeName = business.place_name ? String(business.place_name) : "";
    const ratingCount = Number(business.rating_count || 0);
    const ratingAvg = Number(business.rating_avg || 0);
    const back = localePath(locale, `/business/${slug}`);
    return (
      <div className="space-y-6">
        <PageIntro locale={locale} title={String(business.name)} summary={String(business.description)} />
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill tone={verified ? "accent" : "warn"}>{verified ? "Verified" : t(locale, "unverified")}</StatusPill>
          <StatusPill tone="champagne">Directory listing</StatusPill>
          {ratingCount > 0 ? <StatusPill tone="brand">{ratingAvg.toFixed(1)} · {ratingCount} review{ratingCount === 1 ? "" : "s"}</StatusPill> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {phone ? (
            <a className={button} href={`tel:${phone.replace(/\s/g, "")}`}>
              Call {phone}
            </a>
          ) : null}
          {website ? (
            <a className={button} href={website} rel="noopener noreferrer" target="_blank">
              Website
            </a>
          ) : null}
          {mapped ? (
            <a
              className={button}
              href={`https://www.openstreetmap.org/directions?to=${latitude}%2C${longitude}`}
              rel="noopener noreferrer"
              target="_blank"
            >
              Directions
            </a>
          ) : null}
          <ShareLink className={button} title={String(business.name)} url={back} />
          {user ? (
            <form action={bookmarkAction} className="inline">
              <HiddenLocale locale={locale} />
              <input type="hidden" name="type" value="business" />
              <input type="hidden" name="id" value={String(business.id)} />
              <input type="hidden" name="return" value={back} />
              <button className={button}>{t(locale, "bookmark")}</button>
            </form>
          ) : null}
        </div>
        {images.length ? (
          <section className="space-y-3" aria-label="Gallery">
            <SectionHeading title="Gallery" as="h2" summary="Photos supplied by the listing owner or verifier." />
            <div className="catalogue-grid">
              {images.map((image, index) => (
                <Still key={`${image.image_url}-${index}`} src={image.image_url} alt={`${String(business.name)} photo ${index + 1}`} />
              ))}
            </div>
          </section>
        ) : null}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,22rem)] lg:items-start">
          <section className="glass-card space-y-3 p-5">
            <SectionHeading title="About" as="h2" summary="Published directory profile — not a news story or sponsored placement." />
            <Prose text={String(business.description)} />
            {reviews.length ? (
              <div className="space-y-2 border-t border-black/10 pt-4 dark:border-white/10">
                <p className="text-sm font-semibold">Recent reviews</p>
                <ul className="space-y-2">
                  {reviews.slice(0, 3).map((review) => (
                    <li key={`${review.display_name}-${review.created_at}`} className="rounded-2xl bg-white/50 px-3 py-2 text-sm dark:bg-white/5">
                      <p className="font-semibold">{review.rating}/5 · {review.display_name}</p>
                      <p className="mt-1 whitespace-pre-wrap text-muted">{review.body}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
          <aside className="space-y-4">
            <section className="glass-card space-y-2 p-5">
              <SectionHeading title="Hours" as="h3" summary="Africa/Johannesburg. Empty rows mean the owner has not saved hours yet." />
              <BusinessHoursPanel hours={hours} />
            </section>
            <section className="glass-card space-y-2 p-5">
              <SectionHeading title="Contact" as="h3" summary="Direct details from the published listing." />
              {placeName ? <p className="text-sm"><span className="font-semibold">Location · </span>{placeName}</p> : null}
              {address ? <p className="text-sm whitespace-pre-wrap"><span className="font-semibold">Address · </span>{address}</p> : null}
              {phone ? <p className="text-sm"><span className="font-semibold">{t(locale, "phone")} · </span><a className="font-semibold text-[#1d4e89]" href={`tel:${phone.replace(/\s/g, "")}`}>{phone}</a></p> : null}
              {email ? <p className="text-sm"><span className="font-semibold">Email · </span><a className="font-semibold text-[#1d4e89]" href={`mailto:${email}`}>{email}</a></p> : null}
              {website ? (
                <p className="text-sm">
                  <span className="font-semibold">Website · </span>
                  <a className="font-semibold text-[#1d4e89] break-all" href={website} rel="noopener noreferrer" target="_blank">
                    {websiteRaw}
                  </a>
                </p>
              ) : null}
              {!placeName && !address && !phone && !email && !website ? (
                <p className="text-sm text-muted">No contact fields are saved on this listing yet.</p>
              ) : null}
            </section>
          </aside>
        </div>
        <section className="space-y-3">
          <SectionHeading
            title="Offers"
            as="h2"
            summary="Published promotions linked to this business. Empty means none are live — not demo deals."
          />
          {deals.length ? (
            <ul className="catalogue-grid">
              {deals.map((deal) => (
                <li key={String(deal.id)} className="glass-card lift p-4">
                  <Link className="font-serif text-xl" href={localePath(locale, `/deals/${deal.id}`)}>
                    {String(deal.title)}
                  </Link>
                  <p className="mt-1 text-sm text-muted">{String(deal.description)}</p>
                  {deal.ends_at ? <p className="mt-2 text-xs uppercase tracking-wide text-emerald">Ends {String(deal.ends_at).slice(0, 10)}</p> : null}
                </li>
              ))}
            </ul>
          ) : (
            <div className="glass-card space-y-2 p-5 text-sm">
              <p className="text-muted">No published offer is linked to this business yet.</p>
              <p>
                Business owners can add time-limited deals after the listing is approved. Use the{" "}
                <Link className="font-semibold text-[#1d4e89]" href={localePath(locale, "/submit")}>
                  {t(locale, "nav.submissionCentre")}
                </Link>{" "}
                or browse{" "}
                <Link className="font-semibold text-[#1d4e89]" href={localePath(locale, "/deals")}>
                  {t(locale, "dept.deals")}
                </Link>
                .
              </p>
            </div>
          )}
        </section>
        <section className="space-y-2">
          <SectionHeading title="Enquire" as="h2" summary="Opens a real enquiry thread for the business owner. This is not a payment." />
          {user ? (
            <form action={enquiryAction} className="glass-card max-w-xl space-y-2 p-4">
              <HiddenLocale locale={locale} />
              <input type="hidden" name="kind" value="business" />
              <input type="hidden" name="id" value={String(business.id)} />
              <input type="hidden" name="return" value={back} />
              <textarea name="message" required className={control} placeholder="What would you like to ask?" />
              <button className={button}>{t(locale, "send")}</button>
            </form>
          ) : (
            <p className="text-sm">
              <Link className="font-semibold" href={localePath(locale, `/auth/sign-in?next=/business/${slug}`)}>
                Sign in
              </Link>{" "}
              to send an enquiry.
            </p>
          )}
        </section>
        <BusinessClaimBlock locale={locale} slug={slug} businessId={String(business.id)} ownerId={String(business.owner_id)} userId={user?.id || null} />
      </div>
    );
  }
  if (section === "marketplace") {
    const product = getProduct(slug);
    if (!product) notFound();
    const reviews = (product.reviews as Array<{ id?: string; rating: number; body: string; created_at: string; display_name: string }>) || [];
    return (
      <div>
        <Notice error={query.error} notice={query.notice === "reviewed" ? "Review saved." : query.notice} />
        <PageIntro locale={locale} title={String(product.title)} summary={String(product.description)} disclaimer={t(locale, "disclaimer.payments")} />
        <p className="font-serif text-3xl"><Money cents={Number(product.price_cents)} /></p>
        <div className="mt-4 grid gap-3">{(product.images as Array<{ image_url: string }>).map((image) => <Still key={image.image_url} src={image.image_url} alt={String(product.title)} />)}</div>
        {user ? (
          <form action={orderAction} className="mt-4 max-w-md space-y-3">
            <HiddenLocale locale={locale} />
            <input type="hidden" name="id" value={String(product.id)} />
            <input type="hidden" name="slug" value={slug} />
            <Field label="Quantity">
              <input className={control} name="quantity" type="number" min={1} max={20} defaultValue="1" />
            </Field>
            <Field label="Fulfilment">
              <select name="fulfilment" className={control} defaultValue="collection">
                <option value="collection">Collection</option>
                <option value="delivery">Delivery</option>
              </select>
            </Field>
            <Field label="Notes">
              <textarea name="notes" className={control} rows={2} />
            </Field>
            <button className={button}>{t(locale, "order")} (unpaid until verified)</button>
            <p className="text-xs text-muted">Creates an unpaid order. Pay from Account → Orders only when Paystack is configured — never marked paid here.</p>
          </form>
        ) : (
          <Link href={localePath(locale, "/auth/sign-in")}>{t(locale, "signIn")}</Link>
        )}
        {user ? (
          <form action={cartAction} className="mt-3 flex flex-wrap items-end gap-2">
            <HiddenLocale locale={locale} />
            <input type="hidden" name="intent" value="add" />
            <input type="hidden" name="product" value={String(product.id)} />
            <input type="hidden" name="return" value={`/marketplace/${slug}`} />
            <Field label="Qty"><input className={control} name="quantity" type="number" min={1} max={20} defaultValue="1" /></Field>
            <button className={button}>Add to cart</button>
            <Link className="text-sm font-semibold" href={localePath(locale, "/cart")}>View cart</Link>
          </form>
        ) : null}
        <section className="mt-6 space-y-2">
          <SectionHeading title="Enquire about this listing" as="h2" summary="Sends a message to the seller. Enquiry is not a cart checkout and never marks paid." />
          {user ? (
            <form action={enquiryAction} className="glass-card max-w-xl space-y-2 p-4">
              <HiddenLocale locale={locale} />
              <input type="hidden" name="kind" value="product" />
              <input type="hidden" name="id" value={String(product.id)} />
              <input type="hidden" name="return" value={localePath(locale, `/marketplace/${slug}`)} />
              <textarea name="message" className={control} required placeholder={t(locale, "description")} />
              <button className={button}>{t(locale, "send")}</button>
            </form>
          ) : (
            <p className="text-sm">
              <Link className="font-semibold" href={localePath(locale, `/auth/sign-in?next=/marketplace/${slug}`)}>
                Sign in
              </Link>{" "}
              to enquire.
            </p>
          )}
        </section>
        <section className="mt-6 space-y-3">
          <SectionHeading title="Reviews" as="h2" summary="Buyer reviews after a verified paid order. Empty means none yet — not demo content." />
          {reviews.length ? (
            <ul className="space-y-2">
              {reviews.map((review) => (
                <li key={String(review.id || `${review.display_name}-${review.created_at}`)} className="rounded-2xl bg-white/60 px-4 py-3 text-sm">
                  <p className="font-semibold">{review.rating}/5 · {review.display_name}</p>
                  <p className="mt-1 whitespace-pre-wrap">{review.body}</p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState locale={locale} title="No reviews yet" hint="Buyers can leave one after a paid order is verified." />
          )}
          {user ? (
            <form action={orderAction} className="max-w-xl space-y-2">
              <HiddenLocale locale={locale} />
              <input type="hidden" name="intent" value="review" />
              <input type="hidden" name="id" value={String(product.id)} />
              <input type="hidden" name="slug" value={slug} />
              <Field label="Rating 1–5">
                <input className={control} name="rating" type="number" min={1} max={5} required defaultValue={5} />
              </Field>
              <Field label="Review">
                <textarea className={control} name="body" required rows={3} placeholder="How was this purchase?" />
              </Field>
              <button className={button}>Submit review</button>
            </form>
          ) : null}
        </section>
      </div>
    );
  }
  if (section === "jobs") {
    const job = get<Record<string, unknown>>("SELECT * FROM jobs WHERE id = ? AND status = 'published'", slug);
    if (!job) notFound();
    const destination = get<{ destination_url: string | null }>("SELECT destination_url FROM job_verifications WHERE job_id = ? AND destination_url IS NOT NULL ORDER BY checked_at DESC LIMIT 1", slug);
    return <div><Notice error={query.error} /><PageIntro locale={locale} title={String(job.title)} summary={String(job.description)} /><p className="text-sm uppercase text-emerald">{String(job.job_type)}</p><p className="mt-2 text-sm">{job.closing_date ? `Closes ${String(job.closing_date).slice(0, 10)}` : "No closing date is recorded."}</p>{destination?.destination_url ? <p className="mt-2"><a className="font-semibold text-[#1d4e89]" href={destination.destination_url} rel="noopener noreferrer">Open the application page</a></p> : null}<p className="mt-3 max-w-xl text-sm">Do not pay a fee to apply. Report this vacancy if the employer asks for money or banking details.</p>{user ? <form action={bookmarkAction} className="mt-3"><HiddenLocale locale={locale} /><input type="hidden" name="type" value="job" /><input type="hidden" name="id" value={slug} /><input type="hidden" name="return" value={localePath(locale, `/jobs/${slug}`)} /><button className={button}>{t(locale, "bookmark")}</button></form> : null}{user ? <form action={cityDeskAction} className="mt-3 max-w-xl space-y-2"><HiddenLocale locale={locale} /><input type="hidden" name="intent" value="report-vacancy" /><input type="hidden" name="return" value={`/jobs/${slug}`} /><input type="hidden" name="id" value={slug} /><textarea name="reason" required className={control} placeholder="What looks wrong" /><button className={button}>Report vacancy</button></form> : null}{user ? <form action={applyAction} className="mt-4 max-w-xl space-y-3"><HiddenLocale locale={locale} /><input type="hidden" name="id" value={slug} /><Field label="Cover letter"><textarea name="coverLetter" className={control} rows={5} required /></Field><Field label="CV PDF"><input name="cv" type="file" accept="application/pdf" /></Field><button className={button}>{t(locale, "apply")}</button></form> : null}</div>;
  }
  if (section === "learn") {
    const course = getCourse(slug, user?.id);
    if (!course) notFound();
    const quizzes = course.quizzes as Array<{ id: string; title: string }>;
    const lessons = course.lessons as Array<{ id: string; title: string; content_text?: string }>;
    const enrolled = Boolean(course.enrolment);
    return (
      <div>
        <Notice error={query.error} notice={query.notice} />
        <PageIntro locale={locale} title={String(course.title)} summary={String(course.description)} disclaimer={t(locale, "disclaimer.learn")} />
        <p>{Number(course.price_cents) ? <Money cents={Number(course.price_cents)} /> : t(locale, "free")}</p>
        <ul className="mt-4 space-y-4">
          {lessons.map((lesson) => (
            <li key={lesson.id} className="rounded-2xl bg-white p-4 dark:bg-white/5">
              <h2 className="font-serif text-2xl">{lesson.title}</h2>
              {enrolled && lesson.content_text ? <p className="mt-2 whitespace-pre-wrap">{lesson.content_text}</p> : null}
              {enrolled ? <form action={lessonAction} className="mt-3"><HiddenLocale locale={locale} /><input type="hidden" name="id" value={lesson.id} /><input type="hidden" name="slug" value={slug} /><button className={button}>{t(locale, "save")}</button></form> : null}
            </li>
          ))}
        </ul>
        {user ? <form action={enrolAction} className="mt-4"><HiddenLocale locale={locale} /><input type="hidden" name="id" value={String(course.id)} /><input type="hidden" name="slug" value={slug} /><button className={button}>{t(locale, "enrol")}</button></form> : null}
        {enrolled ? <form action={certificateAction} className="mt-4"><HiddenLocale locale={locale} /><input type="hidden" name="id" value={String(course.id)} /><input type="hidden" name="slug" value={slug} /><button className={button}>{t(locale, "certificate")}</button></form> : null}
        {quizzes.map((quiz) => <Quiz key={quiz.id} id={quiz.id} title={quiz.title} locale={locale} slug={slug} enrolled={enrolled} />)}
      </div>
    );
  }
  if (section === "events") {
    const event = listEvents().find((item) => item.slug === slug || item.id === slug);
    if (!event) notFound();
    const types = all<{ id: string; ticket_type: string; price_cents: number; capacity: number; reserved_count: number }>("SELECT id, ticket_type, price_cents, capacity, reserved_count FROM event_tickets WHERE event_id = ?", event.id);
    return <div><Notice error={query.error} /><PageIntro locale={locale} title={String(event.title)} summary={String(event.description)} /><p><When locale={locale} value={String(event.start_at)} /> · {String(event.venue || "")}</p>{types.length ? <ul className="mt-4 space-y-2">{types.map((ticket) => <li key={ticket.id} className="text-sm">{ticket.ticket_type} · <Money cents={ticket.price_cents} />{ticket.capacity ? ` · ${Math.max(ticket.capacity - ticket.reserved_count, 0)} listed as available` : ""}</li>)}</ul> : <p className="mt-3 text-sm">No ticket type is listed. Registering interest is not a ticket.</p>}{user && types.length ? <form action={ticketOrderAction} className="mt-4 flex flex-wrap gap-2"><HiddenLocale locale={locale} /><select name="ticket" className={control}>{types.map((ticket) => <option key={ticket.id} value={ticket.id}>{ticket.ticket_type}</option>)}</select><input name="quantity" type="number" min={1} max={8} defaultValue={1} title="Group bookings are limited to 8 tickets" aria-label="Quantity, max group size 8" className="w-20 rounded-full border px-3 py-2" /><input name="group_name" placeholder="Group name (optional)" className="w-44 rounded-full border px-3 py-2" /><button className={button}>Reserve unpaid</button></form> : null}<div className="mt-4 flex flex-wrap gap-3">{user ? <form action={attendAction}><HiddenLocale locale={locale} /><input type="hidden" name="id" value={String(event.id)} /><input type="hidden" name="slug" value={slug} /><button className={button}>{t(locale, "register.event")}</button></form> : null}{user ? <form action={bookmarkAction}><HiddenLocale locale={locale} /><input type="hidden" name="type" value="event" /><input type="hidden" name="id" value={String(event.id)} /><input type="hidden" name="return" value={localePath(locale, `/events/${slug}`)} /><button className={button}>{t(locale, "bookmark")}</button></form> : null}</div></div>;
  }
  if (section === "creators") {
    const post = getCreatorPost(slug);
    if (!post) notFound();
    return (
      <article>
        <PageIntro locale={locale} kicker={String(post.display_name)} title={String(post.title)} summary={String(post.content_type)} />
        {post.sponsored ? <p className="mb-3 text-sm font-semibold uppercase text-emerald">Sponsored · {String(post.sponsor_label)}</p> : null}
        <Prose text={String(post.body)} />
        {user ? <form action={deskAction} className="mt-4"><HiddenLocale locale={locale} /><input type="hidden" name="intent" value="follow-creator" /><input type="hidden" name="id" value={String(post.creator_id)} /><input type="hidden" name="return" value={localePath(locale, `/creators/${slug}`)} /><button className={button}>{t(locale, "follow")}</button></form> : null}
      </article>
    );
  }
  const key = moduleKeyForSection(section);
  if (!key) notFound();
  const record = getRecord(key, slug);
  if (!record) notFound();
  return (
    <div>
      <Notice error={query.error} notice={query.notice} />
      <PageIntro locale={locale} title={String(record.title || record.name)} summary={String(record.description || "")} disclaimer={meta.disclaimerKey ? t(locale, meta.disclaimerKey) : undefined} />
      {section === "notices" ? <p className="text-sm">{String(record.notice_type || "Notice")} · {record.expires_at ? `Valid until ${String(record.expires_at).slice(0, 16)}` : "No expiry recorded"}</p> : null}
      {record.price_cents ? <p className="text-2xl"><Money cents={Number(record.price_cents)} /></p> : null}
      {record.goal_cents ? <p>{t(locale, "pledge")}: <Money cents={Number(record.goal_cents)} /></p> : null}
      {section === "food" ? <Menu placeId={slug} locale={locale} owner={user?.id === record.owner_id} /> : null}
      {section === "sports" ? <Club teamId={slug} teamName={String(record.name)} locale={locale} owner={user?.id === record.owner_id} /> : null}
      <RecordActions
        locale={locale}
        section={section}
        id={slug}
        user={Boolean(user)}
        owner={user?.id === record.owner_id}
        featured={Number(record.featured || 0) === 1}
      />
    </div>
  );
}

function Menu({ placeId, locale, owner }: { placeId: string; locale: string; owner: boolean }) {
  const items = listMenu(placeId);
  const back = localePath(locale, `/food/${placeId}`);
  return (
    <section className="mt-6">
      <h2 className="font-serif text-2xl">Menu</h2>
      {items.length ? <ul className="mt-2 space-y-2">{items.map((item) => <li key={String(item.id)} className="flex justify-between rounded-2xl bg-white px-4 py-3 dark:bg-white/5"><span>{String(item.name)}</span><Money cents={Number(item.price_cents)} /></li>)}</ul> : <p className="text-sm text-muted">{t(locale, "empty")}</p>}
      {owner ? <form action={deskAction} className="mt-4 max-w-md space-y-2"><HiddenLocale locale={locale} /><input type="hidden" name="intent" value="menu" /><input type="hidden" name="id" value={placeId} /><input type="hidden" name="return" value={back} /><input name="name" required className={control} placeholder="Dish" /><input name="price" required className={control} placeholder="45.00" /><button className={button}>{t(locale, "save")}</button></form> : null}
    </section>
  );
}

function Club({ teamId, teamName, locale, owner }: { teamId: string; teamName: string; locale: string; owner: boolean }) {
  const players = listPlayers(teamId);
  const fixtures = listFixtures().filter((item) => item.home_name === teamName || item.away_name === teamName);
  const back = localePath(locale, `/sports/${teamId}`);
  return (
    <section className="mt-6 space-y-4">
      <h2 className="font-serif text-2xl">Players</h2>
      {players.length ? <ul>{players.map((player) => <li key={String(player.id)}>{String(player.name)} {player.position ? `· ${String(player.position)}` : ""}</li>)}</ul> : <p className="text-sm text-muted">{t(locale, "empty")}</p>}
      {owner ? <form action={deskAction} className="max-w-md space-y-2"><HiddenLocale locale={locale} /><input type="hidden" name="intent" value="player" /><input type="hidden" name="id" value={teamId} /><input type="hidden" name="return" value={back} /><input name="name" required className={control} placeholder="Player" /><input name="position" className={control} placeholder="Position" /><button className={button}>{t(locale, "save")}</button></form> : null}
      <h2 className="font-serif text-2xl">Fixtures</h2>
      <ul className="space-y-2">{fixtures.slice(0, 8).map((fixture) => <li key={String(fixture.id)}>{String(fixture.home_name)} {fixture.home_score == null ? "" : String(fixture.home_score)}–{fixture.away_score == null ? "" : String(fixture.away_score)} {String(fixture.away_name)}</li>)}</ul>
    </section>
  );
}

function CommentBox({ locale, kind, id, back, user }: { locale: string; kind: string; id: string; back: string; user: boolean }) {
  if (!user) return <p className="mt-8"><Link href={localePath(locale, "/auth/sign-in")}>{t(locale, "signIn")}</Link></p>;
  return <form action={commentAction} className="mt-8 max-w-xl space-y-3"><HiddenLocale locale={locale} /><input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} /><input type="hidden" name="return" value={back} /><textarea name="body" required className={control} rows={4} placeholder={t(locale, "comment.placeholder")} /><button className={button}>{t(locale, "send")}</button></form>;
}

function ReportBox({ locale, type, id, back, user }: { locale: string; type: string; id: string; back: string; user: boolean }) {
  if (!user) return null;
  return <form action={reportAction} className="mt-6 max-w-xl space-y-2"><HiddenLocale locale={locale} /><input type="hidden" name="type" value={type} /><input type="hidden" name="id" value={id} /><input type="hidden" name="return" value={back} /><Field label={t(locale, "report.reason")}><input name="reason" className={control} required /></Field><button className={button}>{t(locale, "report")}</button></form>;
}

function RecordActions({
  locale,
  section,
  id,
  user,
  owner = false,
  featured = false,
}: {
  locale: string;
  section: string;
  id: string;
  user: boolean;
  owner?: boolean;
  featured?: boolean;
}) {
  if (!user && section === "property") {
    return (
      <p className="mt-4 text-sm">
        <Link className="font-semibold" href={localePath(locale, "/auth/sign-in?next=/property")}>
          Sign in
        </Link>{" "}
        to request a viewing or a stay.
      </p>
    );
  }
  if (!user) return null;
  const back = localePath(locale, `/${section}/${id}`);
  if (section === "voice") return <form action={simpleAction} className="mt-4"><HiddenLocale locale={locale} /><input type="hidden" name="intent" value="sign-petition" /><input type="hidden" name="id" value={id} /><input type="hidden" name="return" value={back} /><button className={button}>{t(locale, "sign.petition")}</button></form>;
  if (section === "support") return <form action={simpleAction} className="mt-4 flex gap-2"><HiddenLocale locale={locale} /><input type="hidden" name="intent" value="pledge" /><input type="hidden" name="id" value={id} /><input type="hidden" name="return" value={back} /><input name="amount" className={control} placeholder="50.00" /><button className={button}>{t(locale, "pledge")}</button></form>;
  if (section === "services") return <form action={simpleAction} className="mt-4 space-y-2"><HiddenLocale locale={locale} /><input type="hidden" name="intent" value="quote" /><input type="hidden" name="id" value={id} /><input type="hidden" name="return" value={back} /><textarea name="message" className={control} required /><button className={button}>{t(locale, "quote")}</button></form>;
  if (section === "competitions") return <form action={simpleAction} className="mt-4 space-y-2"><HiddenLocale locale={locale} /><input type="hidden" name="intent" value="enter" /><input type="hidden" name="id" value={id} /><input type="hidden" name="return" value={back} /><textarea name="answer" className={control} /><button className={button}>{t(locale, "submit")}</button></form>;
  if (section === "deals") return <form action={simpleAction} className="mt-4"><HiddenLocale locale={locale} /><input type="hidden" name="intent" value="save-deal" /><input type="hidden" name="id" value={id} /><input type="hidden" name="return" value={back} /><button className={button}>{t(locale, "bookmark")}</button></form>;
  if (section === "property" && user) {
    return (
      <div className="mt-6 space-y-4">
        <SectionHeading
          title="Viewing and stay requests"
          as="h2"
          summary="Requests notify the owner. Scheduling happens from Account → Listings. Neither form collects payment."
        />
        <div className="flex flex-wrap gap-2">
          <StatusPill tone={featured ? "champagne" : "neutral"}>{featured ? "Featured" : "Standard listing"}</StatusPill>
          {owner ? <StatusPill tone="brand">You own this listing</StatusPill> : null}
        </div>
        {owner ? (
          <form action={propertyVisitAction} className="glass-card flex flex-wrap items-center gap-2 p-4">
            <HiddenLocale locale={locale} />
            <input type="hidden" name="intent" value="feature" />
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="return" value={back} />
            <input type="hidden" name="featured" value={featured ? "0" : "1"} />
            <button className={button}>{featured ? "Remove featured listing" : "Feature this listing"}</button>
            <span className="text-sm text-muted">{featured ? "Currently featured." : "Needs Growth business plan, feature_property, or admin."}</span>
          </form>
        ) : null}
        <form action={propertyVisitAction} className="glass-card flex flex-wrap gap-2 p-4">
          <HiddenLocale locale={locale} />
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="return" value={back} />
          <input type="datetime-local" name="when" required className={control} />
          <input name="note" placeholder="Note for the owner" className={control} />
          <button className={button}>Request a viewing</button>
        </form>
        <form action={propertyVisitAction} className="glass-card flex flex-wrap gap-2 p-4">
          <HiddenLocale locale={locale} />
          <input type="hidden" name="intent" value="stay" />
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="return" value={back} />
          <input type="date" name="arrive" required className={control} aria-label="Arrive" />
          <input type="date" name="depart" required className={control} aria-label="Depart" />
          <button className={button}>Request a stay</button>
        </form>
        {owner ? (
          <p className="text-sm">
            Respond to viewing requests in{" "}
            <Link className="font-semibold" href={localePath(locale, "/account/listings")}>
              Account → Listings
            </Link>
            .
          </p>
        ) : null}
      </div>
    );
  }
  return null;
}

function Quiz({ id, title, locale, slug, enrolled }: { id: string; title: string; locale: string; slug: string; enrolled: boolean }) {
  const questions = publicQuiz(id);
  return (
    <section className="mt-6 rounded-3xl bg-white p-5 dark:bg-white/5">
      <h2 className="font-serif text-2xl">{title}</h2>
      {enrolled ? (
        <form action={quizAction} className="mt-3 space-y-4">
          <HiddenLocale locale={locale} />
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="count" value={String(questions.length)} />
          <ol className="list-decimal space-y-3 pl-5">
            {questions.map((question, index) => (
              <li key={question.id}>
                <p>{question.prompt}</p>
                {question.options.map((option, optionIndex) => (
                  <label key={option} className="mt-1 flex gap-2 text-sm"><input type="radio" name={`answer${index}`} value={String(optionIndex)} required />{option}</label>
                ))}
              </li>
            ))}
          </ol>
          <button className={button}>{t(locale, "submit")}</button>
        </form>
      ) : <p className="mt-2 text-sm text-muted">{t(locale, "enrol")}</p>}
    </section>
  );
}

function Related({ locale, category, articleId, newsId }: { locale: string; category: string; articleId?: string; newsId?: string }) {
  const items = category ? relatedStories(category, { articleId, newsId }) : [];
  if (!items.length) return <p className="mt-6 text-sm">No other published story is in this category.</p>;
  return (
    <section className="mt-6">
      <h2 className="font-serif text-2xl">Related</h2>
      <ul className="mt-2 space-y-2">{items.map((item) => <li key={item.href} className="text-sm"><Link className="font-semibold" href={localePath(locale, item.href)}>{item.title}</Link> · {item.source}</li>)}</ul>
    </section>
  );
}

function BusinessHoursPanel({ hours }: { hours: Array<{ weekday: number; opening_time: string; closing_time: string }> }) {
  const names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const state = openNow(hours);
  if (!hours.length) {
    return <p className="text-sm text-muted">Opening hours have not been recorded yet.</p>;
  }
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold text-emerald">
        {state === "unknown" ? "Hours on file" : state === "open" ? "Open now" : "Closed now"} · Africa/Johannesburg
      </p>
      <ul className="space-y-1 text-sm">
        {hours.map((row) => (
          <li key={row.weekday} className="flex justify-between gap-3 border-b border-black/5 py-1 last:border-0 dark:border-white/10">
            <span>{names[row.weekday] || `Day ${row.weekday}`}</span>
            <span className="font-medium tabular-nums">{row.opening_time}–{row.closing_time}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function hoursLabel(hours: Array<{ weekday: number; opening_time: string; closing_time: string }> | undefined): string {
  const rows = hours || [];
  const state = openNow(rows);
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const clock = rows.map((row) => `${names[row.weekday] || row.weekday} ${row.opening_time}–${row.closing_time}`).join(", ");
  if (state === "unknown") return "Opening hours have not been recorded. Saved hours use Africa/Johannesburg.";
  return `${state === "open" ? "Open now" : "Closed now"} (Africa/Johannesburg). ${clock}`;
}

function TranslationDesk({ locale, articleId, back }: { locale: string; articleId: string; back: string }) {
  return (
    <form action={translationAction} className="mt-6 max-w-xl space-y-2">
      <h2 className="font-serif text-2xl">Language draft</h2>
      <p className="text-sm">An Afrikaans or Setswana draft stays unpublished until an editor approves it. Wire stories are not translated here.</p>
      <HiddenLocale locale={locale} />
      <input type="hidden" name="id" value={articleId} />
      <input type="hidden" name="return" value={back} />
      <select name="language" className={control}><option value="af">Afrikaans</option><option value="tn">Setswana</option></select>
      <input name="title" required placeholder="Title" className={control} />
      <textarea name="excerpt" required placeholder="Excerpt" className={control} />
      <textarea name="body" required placeholder="Full article" className={control} rows={6} />
      <button className={button}>Save draft</button>
    </form>
  );
}

function BusinessClaimBlock({
  locale,
  slug,
  businessId,
  ownerId,
  userId,
}: {
  locale: string;
  slug: string;
  businessId: string;
  ownerId: string;
  userId: string | null;
}) {
  if (userId && userId === ownerId) {
    return (
      <section className="glass-card space-y-2 p-4">
        <SectionHeading title="You manage this listing" as="h2" summary="Update details from your listings desk. Ownership transfers only through reviewed claims." />
        <Link className="font-semibold text-emerald" href={localePath(locale, "/account/listings")}>
          Open business listings
        </Link>
      </section>
    );
  }
  const openMine = userId ? openClaimForBusiness(businessId, userId) : null;
  const openAny = openClaimForBusiness(businessId);
  return (
    <section className="space-y-2">
      <SectionHeading
        title="Claim this business"
        as="h2"
        summary="Submit evidence that you are authorised to manage this listing. Ownership does not change until an administrator or verifier approves the claim."
      />
      {!userId ? (
        <p className="text-sm">
          <Link className="font-semibold" href={localePath(locale, `/auth/sign-in?next=/business/${slug}`)}>
            Sign in
          </Link>{" "}
          to start a claim.
        </p>
      ) : openMine ? (
        <p className="glass-card p-4 text-sm">
          Your claim is <StatusPill tone="champagne">{openMine.status}</StatusPill>. Track it under{" "}
          <Link className="font-semibold text-emerald" href={localePath(locale, "/my/submissions")}>
            My submissions
          </Link>
          .
        </p>
      ) : openAny ? (
        <p className="glass-card p-4 text-sm text-muted">
          Another claim is already under review for this business. A second open claim is not accepted until that review finishes.
        </p>
      ) : (
        <form action={claimBusinessAction} className="glass-card max-w-xl space-y-3 p-4">
          <HiddenLocale locale={locale} />
          <input type="hidden" name="id" value={businessId} />
          <input type="hidden" name="slug" value={slug} />
          <Field label="Evidence of authority">
            <textarea
              name="evidence"
              required
              minLength={20}
              rows={5}
              className={control}
              placeholder="Company registration, lease, letter of authority, or other proof that you manage this business."
            />
          </Field>
          <Field label={t(locale, "phone")}>
            <input name="phone" className={control} placeholder="Contact number for verification" />
          </Field>
          <label className="flex gap-2 text-sm">
            <input type="checkbox" name="consent" value="yes" required />
            I confirm this claim is truthful and I am authorised to manage this business.
          </label>
          <button className={button}>Submit claim</button>
        </form>
      )}
    </section>
  );
}
