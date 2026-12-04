import Link from "next/link";
import { notFound } from "next/navigation";
import { localePath, t } from "@/lib/i18n";
import { sectionBySlug } from "@/lib/sections";
import { divisionForSlug } from "@/lib/divisions";
import { Empty, HiddenLocale, Money, PageIntro, StoryCard, When, button, control } from "@/components/chrome";
import { EmptyState } from "@/components/ui/EmptyState";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { StatusPill } from "@/components/ui/StatusPill";
import { PaymentGateNotice } from "@/components/paystack-pay";
import { listCorrections, listDepartmentStories } from "@/server/editorial";
import { listDrafts, listPosts } from "@/server/community";
import { listPodcasts, listVideos, listTalent, radioDesk } from "@/server/media";
import { adProducts, businessCategories, listBusinesses, listProducts, marketplaceCategories } from "@/server/commerce";
import { listCourses, listCreatorPosts, listEvents, listFixtures, listJobs, listRecords, moduleKeyForSection, publicMap, standings } from "@/server/city";
import { listGroups } from "@/server/platform";
import { radioState, wireDesk } from "@/server/citydesk";
import { departmentWires } from "@/server/multisource";
import { NewsroomHome } from "@/components/newsroom";
import { newsNavCategories } from "@/lib/editorial-categories";
import { RadioMini } from "@/components/radio-mini";
import { deskAction, groupAction, jobAlertAction, postAction } from "@/server/actions";
import { askCity, buildBriefing } from "@/server/engage";
import { aiStatus } from "@/server/ai";
import { platformFeeSummary } from "@/server/payments";
import { listJobAlerts } from "@/server/platform";
import { currentUser } from "@/server/session";
import { logPageView } from "@/server/store";
import { MapView } from "@/components/map-view";

const ANALYTICS_SECTIONS = new Set([
  "jobs",
  "marketplace",
  "property",
  "community",
  "business",
  "tickets",
  "schools",
  "education",
  "news",
]);

/** Catalogue commerce surfaces — do not interleave department news/wires as if they were listings. */
const CATALOGUE_SECTIONS = new Set([
  "business",
  "marketplace",
  "advertising",
  "property",
  "events",
  "jobs",
  "tickets",
]);

/** Module catalogues that share the submission-centre chip without commerce surface styling. */
const SUBMISSION_CENTRE_SECTIONS = new Set(["services", "deals"]);

export default async function SectionPage({ params, searchParams }: { params: Promise<{ locale: string; section: string }>; searchParams: Promise<{ error?: string; notice?: string; q?: string; category?: string; soon?: string; view?: string; kind?: string }> }) {
  const { locale, section } = await params;
  const query = await searchParams;
  const meta = sectionBySlug(section);
  if (!meta) notFound();
  const user = await currentUser();
  if (ANALYTICS_SECTIONS.has(section)) logPageView(`/${section}`, user?.id || null);
  const division = divisionForSlug(section);
  const businessCats = section === "business" ? businessCategories() : [];
  const marketCats = section === "marketplace" ? marketplaceCategories() : [];
  const intro = <PageIntro locale={locale} kicker={division ? t(locale, division.labelKey) : t(locale, "department")} title={t(locale, meta.titleKey)} summary={t(locale, meta.summaryKey)} disclaimer={meta.disclaimerKey ? t(locale, meta.disclaimerKey) : undefined} />;
  if (query.error) return <div>{intro}<p role="alert">{query.error}</p></div>;
  const surface = CATALOGUE_SECTIONS.has(section)
    ? "surface-commerce"
    : section === "news" || section === "briefing" || section === "notices"
      ? "surface-news"
      : "surface-dashboard";

  return (
    <div className={`section-stage ${surface} space-y-4 p-4 md:p-6`}>
      {intro}
      {query.notice === "held" ? <p className="mb-4 text-sm">Your report is waiting for review. It is not on the public feed.</p> : null}
      {query.notice === "draft" ? <p className="mb-4 text-sm">Saved as a draft. It is not on the public feed.</p> : null}
      <div className="section-toolbar mb-2 flex flex-wrap items-center gap-3 text-sm">
        <Link className="rounded-full bg-emerald px-4 py-2 font-semibold text-white" href={localePath(locale, `/${section}/new`)}>{t(locale, "create")}</Link>
        {CATALOGUE_SECTIONS.has(section) || SUBMISSION_CENTRE_SECTIONS.has(section) ? (
          <Link className="section-filter-chip" href={localePath(locale, "/submit")}>{t(locale, "nav.submissionCentre")}</Link>
        ) : null}
        {section === "news" ? newsNavCategories().map((category) => <Link key={category.slug} className="section-filter-chip" href={localePath(locale, `/news/${category.slug}`)}>{category.name}</Link>) : null}
        {section === "business"
          ? (
            <>
              <Link className={`section-filter-chip ${!query.category ? "is-active" : ""}`} href={localePath(locale, "/business")}>All</Link>
              {businessCats.map((row) => (
                <Link key={row.slug} className={`section-filter-chip ${query.category === row.slug ? "is-active" : ""}`} href={localePath(locale, `/business?category=${encodeURIComponent(row.slug)}`)}>{row.name}</Link>
              ))}
            </>
          )
          : null}
        {section === "marketplace" ? (
          <>
            <Link className={`section-filter-chip ${!query.category ? "is-active" : ""}`} href={localePath(locale, "/marketplace")}>All</Link>
            {marketCats.map((row) => (
              <Link key={row.slug} className={`section-filter-chip ${query.category === row.slug ? "is-active" : ""}`} href={localePath(locale, `/marketplace?category=${encodeURIComponent(row.slug)}`)}>{row.name}</Link>
            ))}
            <form method="get" className="section-search ml-auto flex min-w-[min(100%,16rem)] flex-1 gap-2 md:max-w-sm">
              {query.category ? <input type="hidden" name="category" value={query.category} /> : null}
              <label className="sr-only" htmlFor="section-q-marketplace">{t(locale, "search")}</label>
              <input id="section-q-marketplace" name="q" defaultValue={query.q || ""} placeholder={t(locale, "search.placeholder")} className="min-w-0 flex-1 rounded-full border border-black/10 bg-white/80 px-3 py-2 dark:border-white/15 dark:bg-white/5" />
              <button className="rounded-full bg-[#0B1F33] px-3 py-2 font-semibold text-white">{t(locale, "search")}</button>
            </form>
          </>
        ) : null}
        {section === "property" || section === "events" ? (
          <Link className="section-filter-chip ml-auto md:ml-0" href={localePath(locale, section === "events" ? "/calendar" : "/property")}>
            {section === "events" ? t(locale, "nav.calendar") : t(locale, "home.allProperty")}
          </Link>
        ) : null}
      </div>
      {section !== "news" && !CATALOGUE_SECTIONS.has(section) ? <DepartmentStories locale={locale} section={section} /> : null}
      {section !== "news" && !CATALOGUE_SECTIONS.has(section) ? <DepartmentWires locale={locale} section={section} /> : null}
      <SectionBody locale={locale} section={section} userId={user?.id || null} isMinor={Boolean(user?.isMinor)} category={query.category} q={query.q} soon={query.soon === "1"} view={query.view} kind={query.kind} />
    </div>
  );
}

function DepartmentWires({ locale, section }: { locale: string; section: string }) {
  const wires = departmentWires(section, 8);
  if (!wires.length) return null;
  return (
    <section className="mb-8 space-y-3" lang={locale}>
      <h2 className="font-serif text-2xl">{t(locale, "ui.wires")}</h2>
      <p className="text-sm text-muted">{t(locale, "ui.wires.note")}</p>
      <div className="space-y-3">
        {wires.map((item) => (
          <article key={String(item.id)} className="news-row">
            <p className="news-kicker">{String(item.source_name || item.publisher)} · {String(item.region)}</p>
            <h3 className="font-serif text-xl">
              {typeof item.canonical_url === "string" && item.canonical_url.startsWith("http") ? (
                <a href={String(item.canonical_url)} rel="noopener noreferrer">{String(item.headline)}</a>
              ) : (
                <Link href={localePath(locale, `/news/${item.slug}`)}>{String(item.headline)}</Link>
              )}
            </h3>
            <p className="text-sm">{String(item.summary)}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function DepartmentStories({ locale, section }: { locale: string; section: string }) {
  const headlines = listDepartmentStories(section, locale, 4, { displayType: "headline" });
  const stories = listDepartmentStories(section, locale, 8, { displayType: "body" });
  if (!headlines.length && !stories.length) return null;
  return (
    <div className="mb-8 space-y-8" lang={locale}>
      {headlines.length ? (
        <section className="space-y-3">
          <h2 className="font-serif text-2xl">Headline News</h2>
          <div className="catalogue-grid">
            {headlines.map((story) => (
              <StoryCard
                key={story.id}
                locale={locale}
                href={localePath(locale, `/news/${story.slug}`)}
                title={story.title}
                excerpt={story.excerpt}
                meta={`Headline · ${story.author} · ${story.readingMinutes} min`}
                image={story.image}
                video={story.video}
                demo={story.demo}
              />
            ))}
          </div>
        </section>
      ) : null}
      {stories.length ? (
        <section className="space-y-3">
          <h2 className="font-serif text-2xl">{t(locale, "ui.deskUpdates")}</h2>
          <div className="catalogue-grid">
            {stories.map((story) => (
              <StoryCard
                key={story.id}
                locale={locale}
                href={localePath(locale, `/news/${story.slug}`)}
                title={story.title}
                excerpt={story.excerpt}
                meta={`${story.author} · ${story.readingMinutes} min`}
                image={story.image}
                video={story.video}
                demo={story.demo}
              />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function SectionBody({ locale, section, userId, isMinor, category, q, soon, view, kind }: { locale: string; section: string; userId: string | null; isMinor?: boolean; category?: string; q?: string; soon?: boolean; view?: string; kind?: string }) {
  if (section === "news") {
    const corrections = listCorrections();
    const deskStories = listDepartmentStories("news", locale, 6);
    const source = wireDesk();
    return (
      <div className="space-y-8">
        <p className="text-sm">
          {source
            ? `${source.active || 1} active wire source${(source.active || 1) === 1 ? "" : "s"} (including “${source.name}”). Last SAnews check ${source.checked ? source.checked.slice(0, 16) : "not yet"}.${source.error ? ` Last error: ${source.error}` : ""}`
            : "No wire sources are installed yet."}{" "}
          SAnews is one contributor among several.{" "}
          <a className="font-semibold text-[#1d4e89]" href="/api/v1/briefing.xml">
            Briefing feed
          </a>
        </p>
        <NewsroomHome locale={locale} />
        {deskStories.length ? (
          <section className="space-y-3">
            <h2 className="font-serif text-2xl">{t(locale, "ui.deskUpdates")}</h2>
            <div className="catalogue-grid">
              {deskStories.map((story) => (
                <StoryCard
                  key={story.id}
                  locale={locale}
                  href={localePath(locale, `/news/${story.slug}`)}
                  title={story.title}
                  excerpt={story.excerpt}
                  meta={`${story.author} · ${t(locale, "ui.deskUpdate")}`}
                  image={story.image}
                  video={story.video}
                  demo={story.demo}
                />
              ))}
            </div>
          </section>
        ) : null}
        <section>
          <h2 className="font-serif text-2xl">{t(locale, "ui.corrections")}</h2>
          {corrections.length ? (
            <ul className="mt-2 space-y-2">
              {corrections.map((item) => (
                <li key={`${item.slug}-${item.created_at}`} className="text-sm">
                  <Link className="font-semibold" href={localePath(locale, `/news/${item.slug}`)}>
                    {item.title}
                  </Link>{" "}
                  · {item.note}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm">{t(locale, "ui.noCorrections")}</p>
          )}
        </section>
      </div>
    );
  }
  if (section === "community") {
    const mode = view === "following" ? "following" : "discover";
    const drafts = view === "drafts" && userId ? listDrafts(userId) : [];
    const feed = view === "drafts" ? { items: [], total: 0 } : listPosts(userId, 1, mode);
    const groups = listGroups();
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2 text-sm">
          <Link className="rounded-full border px-3 py-1" href={localePath(locale, "/community")}>Discover</Link>
          <Link className="rounded-full border px-3 py-1" href={localePath(locale, "/community?view=following")}>Following</Link>
          {userId ? <Link className="rounded-full border px-3 py-1" href={localePath(locale, "/community?view=drafts")}>Drafts</Link> : null}
          <Link className="rounded-full border px-3 py-1" href={localePath(locale, "/books")}>Books</Link>
          <Link className="rounded-full border px-3 py-1" href={localePath(locale, "/live")}>Live notices</Link>
          <Link className="rounded-full border px-3 py-1" href={localePath(locale, "/jobs?kind=volunteer")}>Volunteer opportunities</Link>
        </div>
        <p className="text-sm">Public posts, comments and follows. There is no private chat and no endless video feed. A video, when someone adds one, is a single YouTube or Vimeo post. Volunteer roles are listed under jobs with kind volunteer.</p>
        {view === "following" && !userId ? <p className="text-sm"><Link className="font-semibold" href={localePath(locale, "/auth/sign-in?next=/community")}>Sign in</Link> to see posts from people you follow, or <Link className="font-semibold" href={localePath(locale, "/auth/sign-up")}>create an account</Link> and write one.</p> : null}
        {view === "drafts" ? (drafts.length ? drafts.map((draft) => (
          <article key={draft.id} className="rounded-3xl bg-white p-5 dark:bg-white/5">
            <p className="text-sm text-emerald">Draft · {draft.post_type}</p>
            <p className="mt-2 whitespace-pre-wrap">{draft.body}</p>
            <form action={postAction} className="mt-3"><input type="hidden" name="locale" value={locale} /><input type="hidden" name="intent" value="publish" /><input type="hidden" name="id" value={draft.id} /><button className="text-sm font-semibold">Publish</button></form>
          </article>
        )) : <p className="text-sm">No drafts.</p>) : null}
        {view !== "drafts" && feed.items.length ? feed.items.map((post) => {
          const media = (post.media as Array<{ media_url: string; media_type: string; alt_text: string | null }>) || [];
          const photo = media.find((item) => item.media_type === "image");
          const tags = (post.tags as string[]) || [];
          return (
            <article key={String(post.id)} className="rounded-3xl bg-white p-5 dark:bg-white/5">
              <p className="text-sm text-emerald"><Link href={localePath(locale, `/people/${post.username}`)}>{String(post.display_name)}</Link> · {String(post.post_type)}{post.location_name ? ` · ${String(post.location_name)}` : ""}</p>
              {photo ? <img className="mt-3 max-h-80 w-full rounded-2xl object-cover" src={photo.media_url} alt={photo.alt_text || ""} /> : null}
              <p className="mt-2 whitespace-pre-wrap">{String(post.body)}</p>
              {tags.length ? <p className="mt-2 text-sm">{tags.map((tag) => <Link key={tag} className="mr-2 font-semibold" href={localePath(locale, `/topics/${tag}`)}>#{tag}</Link>)}</p> : null}
              <p className="mt-2 text-sm text-muted">{String(post.reactions)} reactions · {String(post.comments)} comments</p>
              <Link className="mt-3 inline-block text-sm font-semibold" href={localePath(locale, `/community/${post.id}`)}>{t(locale, "open")}</Link>
            </article>
          );
        }) : view === "following" ? <p className="text-sm">No public post from someone you follow yet.</p> : view === "drafts" ? null : userId ? (
          <EmptyState
            locale={locale}
            title={t(locale, "empty")}
            hint="Community posts stay free. Share a local update, question or notice."
            createHref="/community/new"
            createLabel="Write a post"
          />
        ) : <Empty locale={locale} />}
        <section className="space-y-2">
          <h2 className="font-serif text-2xl">Groups</h2>
          {userId && !isMinor ? (
            <form action={groupAction} className="glass-card space-y-2 p-4">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="return" value="/community" />
              <input name="name" placeholder="Group name" required minLength={3} className="w-full rounded-full border px-3 py-2" />
              <textarea name="description" placeholder="What this group is for" required minLength={8} className="w-full rounded-2xl border px-3 py-2" />
              <button className="rounded-full bg-forest px-3 py-2 text-sm text-cloud">Open group</button>
            </form>
          ) : isMinor ? (
            <p className="text-sm text-muted">Accounts under 18 cannot create a group. School-linked joins come later.</p>
          ) : (
            <p className="text-sm"><Link className="font-semibold" href={localePath(locale, "/auth/sign-in?next=/community")}>Sign in</Link> to open a group.</p>
          )}
        </section>
        {groups.length ? <ul className="space-y-2">{groups.map((group) => <li key={String(group.id)} className="glass-card p-3"><strong>{String(group.name)}</strong><p className="text-sm">{String(group.description)}</p>{userId ? <form action={groupAction}><input type="hidden" name="locale" value={locale} /><input type="hidden" name="return" value="/community" /><input type="hidden" name="intent" value="join" /><input type="hidden" name="id" value={String(group.id)} /><button className="text-sm font-semibold">Join</button></form> : null}</li>)}</ul> : <p className="text-sm text-muted">No public groups yet.</p>}
      </div>
    );
  }
  if (section === "podcasts") return grid(locale, listPodcasts(), (item) => ({ href: `/podcasts/${item.slug}`, title: String(item.title), excerpt: String(item.description), demo: Boolean(item.is_demo) }));
  if (section === "tv") return grid(locale, listVideos(), (item) => ({ href: `/tv/${item.slug}`, title: String(item.title), excerpt: String(item.description) }));
  if (section === "radio" || section === "music") {
    const desk = radioDesk();
    const air = radioState();
    return (
      <div className="space-y-6">
        <RadioMini name={air.name} state={air.state} stream={air.stream} programme={air.programme} reason={air.reason} />
        <p className="text-sm text-muted">Suggested slots, not a published schedule: Morning Briefing, Community Connect, News and Updates, Business and Opportunities, Drive Time, Music and Entertainment, Evening Conversations. A slot appears below only after it is saved.</p>
        <ul className="space-y-2">{desk.programmes.map((item) => <li key={String(item.id)} className="rounded-2xl bg-white p-4 dark:bg-white/5">{String(["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][Number(item.weekday)] || item.weekday)} {String(item.start_time)}–{String(item.end_time)} · {String(item.title)}</li>)}</ul>
        {section === "music" ? <p className="text-sm">{t(locale, "disclaimer.radio")} Personal music subscriptions are not a broadcast licence.</p> : null}
      </div>
    );
  }
  if (section === "talent") return grid(locale, listTalent(category), (item) => ({ href: `/talent/${item.id}`, title: String(item.stage_name), excerpt: String(item.biography), meta: String(item.talent_category) }));
  if (section === "marketplace") {
    const fees = platformFeeSummary();
    const products = listProducts({ q, category });
    return (
      <div className="space-y-4">
        <SectionHeading
          title="Marketplace catalogue"
          as="h2"
          summary="Published products only. News wires never appear here. Checkout creates unpaid orders until Paystack verifies."
        />
        <PaymentGateNotice />
        <div className="flex flex-wrap gap-2">
          <StatusPill tone={products.length ? "brand" : "neutral"}>{products.length} listing{products.length === 1 ? "" : "s"}</StatusPill>
          <StatusPill tone="champagne">Commission {fees.marketplaceCommissionPercent}%</StatusPill>
        </div>
        <p className="text-sm text-muted">
          Platform commission after verified payment: {fees.marketplaceCommissionPercent}% ({fees.marketplaceCommissionBps} bps). Seller net is recorded as an owed payout stub — never auto-paid.
        </p>
        <p className="flex flex-wrap gap-3 text-sm">
          <Link className="font-semibold" href={localePath(locale, "/cart")}>
            Open cart
          </Link>
          <Link className="font-semibold" href={localePath(locale, "/marketplace/new")}>
            List a product
          </Link>
        </p>
        {products.length
          ? grid(locale, products, (item) => ({ href: `/marketplace/${item.slug}`, title: String(item.title), excerpt: String(item.description), meta: formatRand(item.price_cents) }))
          : (
            <EmptyState
              locale={locale}
              title="No marketplace listings yet"
              hint="Published products appear here. Checkout creates unpaid orders only — paid status needs provider verification."
              createHref="/marketplace/new"
              createLabel="List a product"
            />
          )}
      </div>
    );
  }
  if (section === "jobs") {
    const alerts = userId ? listJobAlerts(userId) : [];
    const kindFilters = ["job", "volunteer", "internship", "learnership", "apprenticeship", "bursary"] as const;
    const kindQuery = kind && kindFilters.includes(kind as (typeof kindFilters)[number]) ? kind : undefined;
    const jobsHref = (opts: { soon?: boolean; kind?: string }) => {
      const params = new URLSearchParams();
      if (opts.soon) params.set("soon", "1");
      if (opts.kind) params.set("kind", opts.kind);
      const qs = params.toString();
      return localePath(locale, qs ? `/jobs?${qs}` : "/jobs");
    };
    return (
      <div className="space-y-4">
        <p className="glass-card p-4 text-sm">Do not pay an employment application fee through this platform. An employer identity check is not proof that every vacancy from that employer is genuine. Report a listing that asks for money, banking details or an off-platform payment.</p>
        <p className="text-sm">{soon ? <Link className="font-semibold text-[#1d4e89]" href={jobsHref({ kind: kindQuery })}>All open listings</Link> : <Link className="font-semibold text-[#1d4e89]" href={jobsHref({ soon: true, kind: kindQuery })}>Closing within 14 days</Link>}</p>
        <p className="flex flex-wrap gap-2 text-sm">
          <Link className={`rounded-full border px-3 py-1 ${!kindQuery ? "font-semibold" : ""}`} href={jobsHref({ soon })}>All kinds</Link>
          {kindFilters.map((value) => (
            <Link key={value} className={`rounded-full border px-3 py-1 capitalize ${kindQuery === value ? "font-semibold" : ""}`} href={jobsHref({ soon, kind: value })}>{value}</Link>
          ))}
        </p>
        {userId ? (
          <section className="glass-card space-y-3 p-4">
            <h2 className="font-serif text-xl">Job alerts</h2>
            <p className="text-sm text-muted">Save keywords to watch. Matching delivery is separate from this form.</p>
            <form action={jobAlertAction} className="flex flex-wrap gap-2">
              <HiddenLocale locale={locale} />
              <input type="hidden" name="return" value="/jobs" />
              <input name="query" required placeholder="Keywords, such as mining" className={control} />
              <button className={button}>Save alert</button>
            </form>
            {alerts.length ? (
              <ul className="space-y-1 text-sm">
                {alerts.map((alert) => (
                  <li key={alert.id}>{alert.query} · {alert.createdAt.slice(0, 10)}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">No alerts saved yet.</p>
            )}
          </section>
        ) : (
          <p className="text-sm"><Link className="font-semibold" href={localePath(locale, "/auth/sign-in?next=/jobs")}>Sign in</Link> to save a job alert.</p>
        )}
        {kindQuery === "bursary" ? (
          <p className="text-sm text-muted">
            Bursary listings only. See also the{" "}
            <Link className="font-semibold" href={localePath(locale, "/education")}>
              Education
            </Link>{" "}
            bursaries section. The list stays empty until a real bursary is published.
          </p>
        ) : null}
        {grid(locale, listJobs({ withinDays: soon ? 14 : undefined, kind: kindQuery }), (item) => ({ href: `/jobs/${item.id}`, title: String(item.title), excerpt: String(item.description), meta: `${String(item.job_kind || item.job_type)}${item.closing_date ? ` · Closes ${String(item.closing_date).slice(0, 10)}` : ""}` }))}
      </div>
    );
  }
  if (section === "learn") return grid(locale, listCourses(), (item) => ({ href: `/learn/${item.slug}`, title: String(item.title), excerpt: String(item.description), meta: Number(item.price_cents) ? formatRand(item.price_cents) : t(locale, "free") }));
  if (section === "events") {
    const events = listEvents();
    return events.length
      ? grid(locale, events, (item) => ({ href: `/events/${item.slug}`, title: String(item.title), excerpt: String(item.description), meta: String(item.start_at).slice(0, 16) }))
      : (
        <EmptyState
          locale={locale}
          title="No published events yet"
          hint="Organisers publish events here. Tickets are reserved unpaid until Paystack verifies a charge (or free tickets issue immediately)."
          createHref="/events/new"
          createLabel="Create an event"
        >
          <p className="mt-4 flex flex-wrap justify-center gap-2">
            <Link className="section-filter-chip" href={localePath(locale, "/calendar")}>
              {t(locale, "nav.calendar")}
            </Link>
            <Link className="section-filter-chip" href={localePath(locale, "/weekend")}>
              Weekend guide
            </Link>
            <Link className="section-filter-chip" href={localePath(locale, "/submit")}>
              {t(locale, "nav.submissionCentre")}
            </Link>
          </p>
        </EmptyState>
      );
  }
  if (section === "business") {
    const rows = listBusinesses(category);
    const verifiedCount = rows.filter((row) => row.verification_status === "verified").length;
    return (
      <div className="space-y-4">
        <section className="glass-card space-y-3 p-5">
          <SectionHeading
            title="Grow on Rustenburg Today"
            as="h2"
            summary="Listings, advertising and plans stay honest: nothing is marked paid or verified until real review and provider confirmation."
          />
          <p className="text-sm text-muted">
            Register or claim a business, submit promotions for review, book advertising when products are live, and manage published listings from your account.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link className="section-filter-chip" href={localePath(locale, "/submit")}>
              {t(locale, "nav.submissionCentre")}
            </Link>
            <Link className="section-filter-chip" href={localePath(locale, "/advertising")}>
              {t(locale, "dept.advertising")}
            </Link>
            <Link className="section-filter-chip" href={localePath(locale, "/plans?audience=business")}>
              Business plans
            </Link>
            <Link className="section-filter-chip" href={localePath(locale, userId ? "/account/listings" : "/auth/sign-in?next=/account/listings")}>
              {userId ? "Account → Listings" : "Sign in to manage listings"}
            </Link>
            <Link className="section-filter-chip" href={localePath(locale, "/business/new")}>
              Register a business
            </Link>
          </div>
        </section>
        <SectionHeading
          title="Business directory"
          as="h2"
          summary="Published businesses from the directory only — SAnews wires and department headlines are never listed as businesses."
        />
        <div className="flex flex-wrap gap-2">
          <StatusPill tone={rows.length ? "brand" : "neutral"}>{rows.length} published</StatusPill>
          <StatusPill tone={verifiedCount ? "accent" : "champagne"}>{verifiedCount} verified</StatusPill>
        </div>
        <p className="text-sm text-muted">
          Only published directory rows appear below. Register a business to apply; verification is separate from news publishing.
        </p>
        {rows.length ? (
          <p className="text-sm">
            Own a listed business?{" "}
            <Link className="font-semibold text-[#1d4e89]" href={localePath(locale, "/business")}>
              Browse the directory
            </Link>
            , open the listing, then use{" "}
            <span className="font-semibold">Claim this business</span> on that page — evidence is reviewed before ownership changes.{" "}
            <Link className="font-semibold text-[#1d4e89]" href={localePath(locale, "/submit")}>
              {t(locale, "nav.submissionCentre")}
            </Link>
          </p>
        ) : null}
        {rows.length
          ? grid(locale, rows, (item) => ({ href: `/business/${item.slug}`, title: String(item.name), excerpt: String(item.description), meta: item.verification_status === "verified" ? "Verified" : t(locale, "unverified") }))
          : (
            <EmptyState
              locale={locale}
              title="No businesses in the directory yet"
              hint="Register a local business. It stays pending until verification — news stories are never listed as businesses."
              createHref="/business/new"
              createLabel="Register a business"
            >
              <p className="mt-4 text-sm">
                <Link className="font-semibold text-[#1d4e89]" href={localePath(locale, "/submit")}>
                  {t(locale, "nav.submissionCentre")}
                </Link>
                {" — "}
                for news, events and other desks. Claims for an existing listing start on that business page.
              </p>
            </EmptyState>
          )}
      </div>
    );
  }
  if (section === "advertising") {
    const products = adProducts();
    return (
      <div className="space-y-4">
        <SectionHeading
          title="Advertising products"
          as="h2"
          summary="Book a placement product. Campaigns stay unpaid until Paystack verifies (or an admin waives). Impressions and clicks count only after a live campaign records viewable activity."
        />
        <PaymentGateNotice />
        <div className="flex flex-wrap gap-2">
          <StatusPill tone={products.length ? "brand" : "neutral"}>{products.length} product{products.length === 1 ? "" : "s"}</StatusPill>
          <StatusPill tone="warn">No invented paid campaigns</StatusPill>
        </div>
        <p className="text-sm text-muted">
          Campaigns stay submitted and unpaid until an administrator approves them and Paystack verifies payment (or an admin waives payment). This catalogue never invents a live paid campaign.
        </p>
        {products.length
          ? grid(locale, products, (item) => ({ href: "/advertising/new", title: String(item.name), excerpt: String(item.description), meta: formatRand(item.price_cents) }))
          : (
            <EmptyState
              locale={locale}
              title="No advertising products listed"
              hint="Placement products appear here once configured. Submit a campaign from Create when products exist."
              createHref="/advertising/new"
              createLabel="Start a campaign"
            />
          )}
      </div>
    );
  }
  if (section === "map") return <MapView locale={locale} signedIn={Boolean(userId)} points={publicMap().map((point) => ({ id: String(point.id), title: String(point.title), summary: String(point.summary || ""), category: String(point.category || ""), latitude: Number(point.latitude), longitude: Number(point.longitude), source: String(point.source_name || ""), sourceType: String(point.source_type || ""), sourceId: String(point.source_id || ""), verified: point.verification_status === "verified" }))} />;
  if (section === "ask") {
    const answer = q ? askCity(q, locale) : null;
    return (
      <div className="max-w-2xl space-y-4">
        <form method="get" className="space-y-3">
          <label className="block font-semibold" htmlFor="question">{t(locale, "ask.prompt")}</label>
          <input id="question" name="q" defaultValue={q || ""} className="w-full rounded-2xl border px-3 py-3" />
          <button className="rounded-full bg-emerald px-4 py-2 font-semibold text-white">{t(locale, "search")}</button>
        </form>
        {answer?.items.map((item) => <article key={`${item.entityType}-${item.entityId}`} className="rounded-2xl bg-white p-4 dark:bg-white/5"><p className="text-xs uppercase text-emerald">{item.entityType}</p><Link href={localePath(locale, item.href)} className="font-serif text-2xl">{item.title}</Link><p className="text-sm">{item.body}</p></article>)}
        {answer && !answer.items.length ? <p>{t(locale, "ask.empty")}</p> : null}
      </div>
    );
  }
  if (section === "briefing") {
    if (!userId) return <p><Link href={localePath(locale, "/auth/sign-in")}>{t(locale, "signIn")}</Link></p>;
    const briefing = buildBriefing(userId);
    const blocks = [
      ["news", briefing.news.map((item) => String(item.title))],
      ["events", briefing.events.map((item) => String(item.title))],
      ["jobs", briefing.jobs.map((item) => String(item.title))],
      ["deals", briefing.deals.map((item) => String(item.title))],
      ["notices", briefing.notices.map((item) => String(item.title))],
    ] as const;
    return <div className="grid gap-4 md:grid-cols-2">{blocks.map(([name, items]) => <section key={name} className="rounded-3xl bg-white p-5 dark:bg-white/5"><h2 className="font-serif text-2xl">{name}</h2>{items.length ? <ul className="mt-2 list-disc pl-5">{items.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="text-sm text-muted">{t(locale, "empty")}</p>}</section>)}</div>;
  }
  if (section === "sports") {
    const teams = listRecords("team");
    const table = standings();
    const fixtures = listFixtures();
    return (
      <div className="space-y-8">
        {teams.length ? grid(locale, teams, (item) => ({ href: `/sports/${item.id}`, title: String(item.name), excerpt: String(item.description), meta: String(item.sport) })) : <Empty locale={locale} />}
        <section>
          <h2 className="font-serif text-2xl">Standings</h2>
          {table.length ? <ul className="mt-2 space-y-1">{table.map((row) => <li key={String(row.id)}>{String(row.name)} · {String(row.sport)} · {String(row.wins)}-{String(row.draws)}-{String(row.losses)}</li>)}</ul> : <p className="text-sm text-muted">{t(locale, "empty")}</p>}
        </section>
        <section>
          <h2 className="font-serif text-2xl">Fixtures</h2>
          {fixtures.length ? <ul className="mt-2 space-y-1">{fixtures.map((item) => <li key={String(item.id)}>{String(item.home_name)} {item.home_score == null ? "–" : String(item.home_score)} {String(item.away_name)} {item.away_score == null ? "" : String(item.away_score)}</li>)}</ul> : <p className="text-sm text-muted">{t(locale, "empty")}</p>}
          {userId && teams.length > 1 ? (
            <form action={deskAction} className="mt-4 max-w-md space-y-2">
              <HiddenLocale locale={locale} />
              <input type="hidden" name="intent" value="fixture" />
              <input type="hidden" name="return" value={localePath(locale, "/sports")} />
              <select name="home" className={control}>{teams.map((team) => <option key={`h-${String(team.id)}`} value={String(team.id)}>{String(team.name)}</option>)}</select>
              <select name="away" className={control}>{teams.map((team) => <option key={`a-${String(team.id)}`} value={String(team.id)}>{String(team.name)}</option>)}</select>
              <input name="start" type="datetime-local" required className={control} />
              <button className={button}>{t(locale, "save")}</button>
            </form>
          ) : null}
        </section>
      </div>
    );
  }
  if (section === "creators") {
    const posts = listCreatorPosts();
    if (!posts.length) return <Empty locale={locale} />;
    return grid(locale, posts, (item) => ({ href: `/creators/${item.id}`, title: String(item.title), excerpt: String(item.body), meta: item.sponsored ? `Sponsored · ${String(item.sponsor_label)}` : String(item.display_name) }));
  }
  if (section === "productivity") {
    return (
      <div className="max-w-2xl space-y-3 text-sm">
        <p>{aiStatus().reason} Nothing on this page sends your text to an outside model.</p>
        <p><Link className="font-semibold" href={localePath(locale, "/tools")}>Document tools</Link> count words and download a file on this server.</p>
        <p><Link className="font-semibold" href={localePath(locale, "/study")}>Study timer</Link>, <Link className="font-semibold" href={localePath(locale, "/languages")}>language practice</Link> and <Link className="font-semibold" href={localePath(locale, "/learners-licence")}>Elite Learner&apos;s Licence Practice</Link> stay free.</p>
      </div>
    );
  }
  if (section === "property") {
    const rows = listRecords("property");
    const featuredCount = rows.filter((row) => Number(row.featured || 0) === 1).length;
    return (
      <div className="space-y-4">
        <SectionHeading
          title="Property board"
          as="h2"
          summary="Published listings only. Open one to request a viewing or a stay. Owners respond from Account → Listings — this board never invents availability."
        />
        <div className="flex flex-wrap gap-2">
          <StatusPill tone={rows.length ? "brand" : "neutral"}>{rows.length} published</StatusPill>
          {featuredCount ? <StatusPill tone="champagne">{featuredCount} featured</StatusPill> : null}
        </div>
        <p className="text-sm text-muted">A new listing stays off this page until it is reviewed. The price is the one the owner entered.</p>
        {userId ? (
          <p className="text-sm">
            <Link className="font-semibold" href={localePath(locale, "/property/new")}>List a property</Link>
            . Manage viewing requests in{" "}
            <Link className="font-semibold" href={localePath(locale, "/account/listings")}>your listings</Link>.
          </p>
        ) : (
          <p className="text-sm">
            <Link className="font-semibold" href={localePath(locale, "/auth/sign-in?next=/property")}>Sign in</Link> to request a viewing, or{" "}
            <Link className="font-semibold" href={localePath(locale, "/auth/sign-up")}>create an account</Link>.
          </p>
        )}
        {rows.length
          ? grid(locale, rows, (item) => ({
              href: `/property/${item.id}`,
              title: String(item.title || item.name),
              excerpt: String(item.description || ""),
              meta: [
                item.price_cents ? formatRand(item.price_cents) : "",
                item.listing_type ? String(item.listing_type) : "",
                Number(item.featured || 0) === 1 ? "Featured" : "",
              ]
                .filter(Boolean)
                .join(" · ") || undefined,
            }))
          : (
            <EmptyState
              locale={locale}
              title="No published properties yet"
              hint="Listings appear after review. Viewing and stay requests open from each listing page."
              createHref="/property/new"
              createLabel="List a property"
            />
          )}
      </div>
    );
  }
  if (section === "services") {
    const rows = listRecords("service");
    return (
      <div className="space-y-4">
        <SectionHeading
          title="Local services"
          as="h2"
          summary="Published service providers only. Quotes open a message thread — not a card payment."
        />
        <p className="text-sm text-muted">
          Cleaners, trades, tutors and other providers appear here after review. Use Create or the submission centre to suggest a listing.
        </p>
        {rows.length
          ? grid(locale, rows, (item) => ({
              href: `/services/${item.id}`,
              title: String(item.name || item.title),
              excerpt: String(item.description || ""),
              meta: item.service_type ? String(item.service_type) : undefined,
            }))
          : (
            <EmptyState
              locale={locale}
              title="No published service providers yet"
              hint="The board stays empty until a real provider is reviewed and published."
              createHref="/services/new"
              createLabel="List a service"
            >
              <p className="mt-4 flex flex-wrap justify-center gap-2">
                <Link className="section-filter-chip" href={localePath(locale, "/submit")}>
                  {t(locale, "nav.submissionCentre")}
                </Link>
                <Link className="section-filter-chip" href={localePath(locale, "/business")}>
                  Business directory
                </Link>
              </p>
            </EmptyState>
          )}
      </div>
    );
  }
  if (section === "support") {
    const rows = listRecords("campaign");
    return (
      <div className="space-y-4">
        <p className="text-sm">
          Published support campaigns stay here. Volunteer roles are listed separately under{" "}
          <Link className="font-semibold" href={localePath(locale, "/jobs?kind=volunteer")}>
            jobs?kind=volunteer
          </Link>
          .
        </p>
        <p className="text-sm">
          <Link className="font-semibold" href={localePath(locale, "/jobs?kind=volunteer")}>
            Browse volunteer opportunities
          </Link>
          {userId ? (
            <>
              {" · "}
              <Link className="font-semibold" href={localePath(locale, "/support/new")}>
                Start a support campaign
              </Link>
            </>
          ) : (
            <>
              {" · "}
              <Link className="font-semibold" href={localePath(locale, "/auth/sign-in?next=/support")}>
                Sign in
              </Link>{" "}
              to start a campaign
            </>
          )}
        </p>
        {rows.length
          ? grid(locale, rows, (item) => ({
              href: `/support/${item.id}`,
              title: String(item.title || item.name),
              excerpt: String(item.description || ""),
              meta: item.goal_cents ? formatRand(item.goal_cents) : undefined,
            }))
          : (
            <Empty locale={locale} />
          )}
      </div>
    );
  }
  const key = moduleKeyForSection(section);
  if (!key) return <Empty locale={locale} />;
  const rows = listRecords(key);
  if (!rows.length) {
    const createLabels: Record<string, string> = {
      tourism: "Add a tourism place",
      health: "Add a health provider",
      property: "List a property",
    };
    const createLabel = createLabels[section];
    return createLabel ? <Empty locale={locale} createHref={`/${section}/new`} createLabel={createLabel} /> : <Empty locale={locale} />;
  }
  return grid(locale, rows, (item) => ({ href: `/${section}/${item.id}`, title: String(item.title || item.name), excerpt: String(item.description || item.biography || ""), meta: section === "notices" ? (item.expires_at ? `Valid until ${String(item.expires_at).slice(0, 16)}` : "No expiry recorded") : item.price_cents ? formatRand(item.price_cents) : undefined }));
}

function grid(locale: string, rows: Array<Record<string, unknown>>, map: (item: Record<string, unknown>) => { href: string; title: string; excerpt?: string; meta?: string; demo?: boolean }) {
  if (!rows.length) return <Empty locale={locale} />;
  return (
    <div className="catalogue-grid">
      {rows.map((row) => {
        const card = map(row);
        return (
          <StoryCard
            key={String(row.id || card.title)}
            locale={locale}
            href={localePath(locale, card.href)}
            title={card.title}
            excerpt={card.excerpt}
            meta={card.meta}
            demo={card.demo}
          />
        );
      })}
    </div>
  );
}

function formatRand(value: unknown): string {
  return typeof value === "number" ? `R${Math.floor(value / 100).toLocaleString("en-ZA")}.${String(value % 100).padStart(2, "0")}` : "";
}

void Money;
void When;
