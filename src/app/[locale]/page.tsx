import Link from "next/link";
import { cookies } from "next/headers";
import { localePath, t, type MessageKey } from "@/lib/i18n";
import { formatMoney } from "@/lib/text";
import { ExploreIcon } from "@/components/explore-icon";
import { Mark } from "@/components/mark";
import { HeroStage } from "@/components/hero-stage";
import { ViewRail } from "@/components/view-rail";
import { LivePanel } from "@/components/live-panel";
import { TopFive } from "@/components/top-five";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { heroScenes, type HeroScene } from "@/lib/hero-scenes";
import { homeEdition } from "@/server/citydesk";
import { cityDiscovery, publishedTickets } from "@/server/discover";
import { locationAction } from "@/server/actions";
import { liveCampaigns, listProducts } from "@/server/commerce";
import { listCourses } from "@/server/city";
import { approvedHero } from "@/server/media-library";
import { listLocationChoices } from "@/server/platform";
import { getMainEditorialStory, listHeadlineStories, listOfficialStories } from "@/server/newsedition";
import { MainEditorialStory } from "@/components/main-editorial";
import { OfficialStories } from "@/components/official-stories";
import { NewsSubscribe } from "@/components/news-subscribe";
import { currentUser } from "@/server/session";
import { EmptyState } from "@/components/ui/EmptyState";

export default async function HomePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams?: Promise<{ subscribe?: string; notice?: string }> }) {
  const { locale } = await params;
  const query = searchParams ? await searchParams : {};
  const locationId = (await cookies()).get("rt_location")?.value || null;
  const places = listLocationChoices();
  const selected = places.find((item) => item.id === locationId) || null;
  const city = cityDiscovery(selected?.id || null);
  const edition = homeEdition();
  const mainEditorial = getMainEditorialStory(selected?.id || null);
  const official = listOfficialStories({ limit: 6, displayType: "body" });
  const headlines = listHeadlineStories({ limit: 5 });
  const user = await currentUser();
  const subscribePrompt = query.subscribe === "1";
  const hero = approvedHero();
  const scenes: HeroScene[] = hero
    ? [{ id: hero.id, src: hero.url, alt: hero.alt, credit: hero.credit, label: "Editor's photograph", place: "Approved for the homepage", href: "/news", note: "Placed by the newsroom. It is shown only while the permission is current.", category: "Newsroom", when: "Current permission", scope: "Shown only while the editor's permission is current." }, ...heroScenes]
    : heroScenes;
  const weatherPlaces = places.flatMap((place) => (
    typeof place.latitude === "number" && typeof place.longitude === "number" && Number.isFinite(place.latitude) && Number.isFinite(place.longitude)
      ? [{ id: place.id, label: place.label, latitude: place.latitude, longitude: place.longitude }]
      : []
  ));
  const rustenburg = weatherPlaces.find((place) => place.label.endsWith("Rustenburg")) || weatherPlaces[0];
  const slides = edition.slides.map((story) => ({ ...story, href: story.external ? story.href : localePath(locale, story.href) }));
  const [lead, ...rest] = edition.latest;
  const ad = liveCampaigns("homepage-banner")[0];
  const market = listProducts({ locationId: selected?.id || undefined }).slice(0, 3);
  const ticketEvents = uniqueTicketEvents(publishedTickets()).slice(0, 3);
  const courses = listCourses().slice(0, 3);
  const dateLocale = locale === "af" ? "af-ZA" : locale === "tn" ? "en-ZA" : "en-GB";
  const editionDate = new Intl.DateTimeFormat(dateLocale, { timeZone: "Africa/Johannesburg", weekday: "long", day: "numeric", month: "long" }).format(new Date());
  return (
    <div className="home-flow" lang={locale}>
      <HeroStage scenes={scenes}>
        <div className="cine-layout">
          <div className="cine-copy cine-copy-tight">
            <Mark />
            <p className="sr-only">{t(locale, "brand")} · {t(locale, "positioning")}</p>
            <p className="cine-brand-line">{t(locale, "brand")}</p>
            <h1 className="cine-headline max-w-2xl font-serif text-4xl leading-[1.05] text-white md:text-5xl">{t(locale, "home.hero")}</h1>
            <p className="cine-lead mt-2 max-w-lg text-base text-[#F4F6F9] md:text-lg">{t(locale, "home.heroSupport")}</p>
            <form action={localePath(locale, "/search")} className="cine-search">
              <label className="sr-only" htmlFor="city-search">{t(locale, "search")}</label>
              <input id="city-search" name="q" placeholder={t(locale, "home.searchWide")} className="min-w-0 flex-1 bg-transparent px-4 py-3 text-[#101827] outline-none" />
              <button className="m-1 rounded-full bg-[#0B1F33] px-4 py-2 text-sm text-white">{t(locale, "search")}</button>
            </form>
            <form action={locationAction} className="cine-place cine-place-hero">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="return" value={localePath(locale)} />
              <label className="sr-only" htmlFor="home-location">{t(locale, "home.place")}</label>
              <select key={selected?.id || "all"} id="home-location" name="location" defaultValue={selected?.id || ""}>
                <option value="">{t(locale, "home.allPlaces")}</option>
                {places.map((place) => <option key={place.id} value={place.id}>{place.label}</option>)}
              </select>
              <button>{t(locale, "home.show")}</button>
            </form>
            <div className="cine-shortcuts">
              {shortcuts.map(([href, label]) => <Link key={href} className="cine-chip" href={localePath(locale, href)}>{t(locale, label)}</Link>)}
            </div>
          </div>
          {rustenburg ? <LivePanel places={weatherPlaces} initialId={rustenburg.id} /> : null}
        </div>
      </HeroStage>

      <section className="home-cluster surface-news home-pad reveal">
        <MainEditorialStory locale={locale} story={mainEditorial} />

        {headlines.length ? (
          <OfficialStories locale={locale} stories={headlines} total={headlines.length} variant="headline" />
        ) : null}

        <OfficialStories locale={locale} stories={official.items} total={official.total} variant="official" />

        <NewsSubscribe locale={locale} userId={user?.id} highlight={subscribePrompt} />

        <p className="edition-bar"><span>{t(locale, "home.editionBar")} · {editionDate}</span><span>{t(locale, "home.independent")}</span></p>
      </section>

      <section className="home-pad section-stage home-city-pulse reveal">
        <SectionHeading
          kicker={t(locale, "home.cityPulseKicker")}
          title={t(locale, "home.cityPulseTitle")}
          summary={t(locale, "home.cityPulseNote")}
          className="home-section-head"
        />
        <div className="home-pulse-grid">
          <article className="home-pulse-card home-pulse-business lift">
            <p className="home-pulse-kicker">{t(locale, "hub.week")}</p>
            {city.businessOfWeek ? (
              <>
                <h3>
                  <Link href={localePath(locale, `/business/${city.businessOfWeek.slug}`)}>{String(city.businessOfWeek.name)}</Link>
                </h3>
                <p>{String(city.businessOfWeek.description || "").slice(0, 160)}{String(city.businessOfWeek.description || "").length > 160 ? "…" : ""}</p>
                <p className="home-pulse-meta">
                  {city.businessOfWeek.verification_status === "verified" ? t(locale, "home.verifiedBusiness") : t(locale, "home.listedBusiness")}
                </p>
              </>
            ) : (
              <EmptyState
                locale={locale}
                className="home-spotlight-empty-state"
                title={t(locale, "home.noBusinessWeek")}
                hint={t(locale, "home.noBusinessWeekHint")}
                createHref="/business"
                createLabel={t(locale, "dept.business")}
              >
                <p className="home-empty-side">
                  <Link href={localePath(locale, "/submit")}>{t(locale, "home.openSubmit")}</Link>
                </p>
              </EmptyState>
            )}
          </article>

          <article className="home-pulse-card lift">
            <div className="home-pulse-head">
              <h3>{t(locale, "home.upcomingEvents")}</h3>
              <Link href={localePath(locale, "/calendar")}>{t(locale, "home.openCalendar")}</Link>
            </div>
            {city.events.length ? (
              <ul className="home-spotlight-list">
                {city.events.slice(0, 4).map((event) => (
                  <li key={String(event.id)}>
                    <Link href={localePath(locale, `/events/${event.slug}`)}>{String(event.title)}</Link>
                    <p>{[event.venue, String(event.start_at || "").slice(0, 16).replace("T", " ")].filter(Boolean).join(" · ")}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="home-spotlight-empty is-light">
                <p>{t(locale, "home.noEvents")}</p>
                <div className="home-empty-actions">
                  <Link href={localePath(locale, "/weekend")}>{t(locale, "home.openWeekend")}</Link>
                  <Link href={localePath(locale, "/submit")}>{t(locale, "home.openSubmit")}</Link>
                </div>
              </div>
            )}
          </article>

          <article className="home-pulse-card lift">
            <div className="home-pulse-head">
              <h3>{t(locale, "dept.notices")}</h3>
              <Link href={localePath(locale, "/notices")}>{t(locale, "home.openNotices")}</Link>
            </div>
            {city.notices.length ? (
              <ul className="home-spotlight-list">
                {city.notices.map((notice) => (
                  <li key={String(notice.id)}>
                    <Link href={localePath(locale, `/notices/${notice.id}`)}>{String(notice.title)}</Link>
                    <p>{String(notice.notice_type || "")}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="home-spotlight-empty is-light">
                <p>{t(locale, "home.noNotices")}</p>
                <div className="home-empty-actions">
                  <Link href={localePath(locale, "/notices/new")}>{t(locale, "home.publishNotice")}</Link>
                  <Link href={localePath(locale, "/submit")}>{t(locale, "home.openSubmit")}</Link>
                </div>
              </div>
            )}
          </article>

          <article className="home-pulse-card lift">
            <div className="home-pulse-head">
              <h3>{t(locale, "home.localOffers")}</h3>
              <Link href={localePath(locale, "/deals")}>{t(locale, "home.openOffers")}</Link>
            </div>
            {city.deals.length ? (
              <ul className="home-spotlight-list">
                {city.deals.map((deal) => (
                  <li key={String(deal.id)}>
                    <Link href={localePath(locale, `/deals/${deal.id}`)}>{String(deal.title)}</Link>
                    <p>
                      {typeof deal.price_cents === "number" ? formatMoney(deal.price_cents) : ""}
                      {deal.ends_at ? ` · ends ${String(deal.ends_at).slice(0, 10)}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="home-spotlight-empty is-light">
                <p>{t(locale, "home.noOffers")}</p>
                <Link href={localePath(locale, "/opportunities")}>{t(locale, "home.openOpportunities")}</Link>
              </div>
            )}
          </article>
        </div>
      </section>

      <section className="home-destinations home-pad reveal">
        <SectionHeading
          kicker={t(locale, "nav.explore")}
          title={t(locale, "home.destinationsTitle")}
          summary={t(locale, "home.destinationsNote")}
          className="home-section-head"
        />
        <div className="home-destinations-grid">
          {destinations.map(([href, label, note, icon]) => (
            <Link key={href} className="home-destination-card lift" href={localePath(locale, href)}>
              <span className="home-destination-icon" aria-hidden="true"><ExploreIcon name={icon} /></span>
              <span className="home-destination-copy">
                <span className="home-destination-title">{t(locale, label)}</span>
                <span className="home-destination-note">{t(locale, note)}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="surface-commerce home-pad section-stage reveal">
        <SectionHeading title={t(locale, "home.cityTrade")} summary={t(locale, "home.cityTradeNote")} className="home-section-head" />
        <div className="home-trade home-spotlight-grid">
          <article className="home-spotlight panel-tickets lift">
            <div className="home-spotlight-head">
              <span className="home-spotlight-icon" aria-hidden="true"><ExploreIcon name="events" /></span>
              <div>
                <h3>{t(locale, "home.tickets")}</h3>
                <Link href={localePath(locale, "/tickets")}>{t(locale, "home.allTickets")}</Link>
              </div>
            </div>
            {ticketEvents.length ? (
              <ul className="home-spotlight-list">
                {ticketEvents.map((event) => (
                  <li key={event.id}>
                    <Link href={localePath(locale, `/events/${event.slug}`)}>{event.title}</Link>
                    <p>{event.venue || event.fromPrice}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="home-spotlight-empty">
                <p>{t(locale, "home.noTickets")}</p>
                <Link href={localePath(locale, "/events/new")}>{t(locale, "home.spotlightCreateEvent")}</Link>
              </div>
            )}
          </article>

          <article className="home-spotlight panel-property lift">
            <div className="home-spotlight-head">
              <span className="home-spotlight-icon" aria-hidden="true"><ExploreIcon name="property" /></span>
              <div>
                <h3>{t(locale, "home.property")}</h3>
                <Link href={localePath(locale, "/property")}>{t(locale, "home.allProperty")}</Link>
              </div>
            </div>
            {city.properties.length ? (
              <ul className="home-spotlight-list">
                {city.properties.slice(0, 3).map((property) => (
                  <li key={String(property.id)}>
                    <Link href={localePath(locale, `/property/${property.id}`)}>{String(property.title)}</Link>
                    <p>
                      {[property.listing_type, property.area_label, typeof property.price_cents === "number" ? formatMoney(property.price_cents) : null]
                        .filter(Boolean)
                        .map(String)
                        .join(" · ")}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="home-spotlight-empty">
                <p>{t(locale, "home.noProperty")}</p>
                <Link href={localePath(locale, "/property/new")}>{t(locale, "home.spotlightCreateProperty")}</Link>
              </div>
            )}
          </article>

          <article className="home-spotlight panel-market lift">
            <div className="home-spotlight-head">
              <span className="home-spotlight-icon" aria-hidden="true"><ExploreIcon name="market" /></span>
              <div>
                <h3>{t(locale, "home.market")}</h3>
                <Link href={localePath(locale, "/marketplace")}>{t(locale, "home.allMarket")}</Link>
              </div>
            </div>
            {market.length ? (
              <ul className="home-spotlight-list">
                {market.map((product) => (
                  <li key={String(product.id)}>
                    <Link href={localePath(locale, `/marketplace/${product.slug}`)}>{String(product.title)}</Link>
                    <p>{typeof product.price_cents === "number" ? formatMoney(product.price_cents) : ""}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="home-spotlight-empty">
                <p>{t(locale, "home.noMarket")}</p>
                <Link href={localePath(locale, "/marketplace/new")}>{t(locale, "home.spotlightCreateMarket")}</Link>
              </div>
            )}
          </article>

          <article className="home-spotlight panel-work lift">
            <div className="home-spotlight-head">
              <span className="home-spotlight-icon" aria-hidden="true"><ExploreIcon name="work" /></span>
              <div>
                <h3>{t(locale, "home.work")}</h3>
                <Link href={localePath(locale, "/jobs")}>{t(locale, "home.allJobs")}</Link>
              </div>
            </div>
            {city.jobs.length ? (
              <ul className="home-spotlight-list">
                {city.jobs.slice(0, 3).map((job) => (
                  <li key={String(job.id)}>
                    <Link href={localePath(locale, `/jobs/${job.id}`)}>{String(job.title)}</Link>
                    {job.job_type ? <p>{String(job.job_type)}</p> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="home-spotlight-empty">
                <p>{t(locale, "home.noJobs")}</p>
                <Link href={localePath(locale, "/jobs/new")}>{t(locale, "home.spotlightCreateJob")}</Link>
              </div>
            )}
          </article>
        </div>
      </section>

      <section className="home-pad section-stage home-civic reveal">
        <SectionHeading
          kicker={t(locale, "home.civicKicker")}
          title={t(locale, "home.civicTitle")}
          summary={t(locale, "home.civicNote")}
          className="home-section-head"
        />
        <div className="home-civic-grid">
          <article className="home-spotlight home-spotlight-light lift">
            <div className="home-spotlight-head">
              <span className="home-spotlight-icon is-soft" aria-hidden="true"><ExploreIcon name="community" /></span>
              <div>
                <h3>{t(locale, "dept.community")}</h3>
                <Link href={localePath(locale, "/community")}>{t(locale, "home.openCommunity")}</Link>
              </div>
            </div>
            <p className="home-spotlight-count">{city.posts.length} {t(locale, "home.civicPostsLabel")}</p>
            {city.posts.length ? (
              <ul className="home-spotlight-list">
                {city.posts.slice(0, 3).map((post) => (
                  <li key={String(post.id)}>
                    <Link href={localePath(locale, `/community/${post.id}`)}>{String(post.display_name)}</Link>
                    <p>{String(post.body).slice(0, 110)}{String(post.body).length > 110 ? "…" : ""}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="home-spotlight-empty is-light">
                <p>{t(locale, "home.noCommunity")}</p>
                <div className="home-empty-actions">
                  <Link href={localePath(locale, "/community/new")}>{t(locale, "home.spotlightCreatePost")}</Link>
                  <Link href={localePath(locale, "/submit")}>{t(locale, "home.openSubmit")}</Link>
                </div>
              </div>
            )}
          </article>

          <article className="home-spotlight home-spotlight-light lift">
            <div className="home-spotlight-head">
              <span className="home-spotlight-icon is-soft" aria-hidden="true"><ExploreIcon name="learn" /></span>
              <div>
                <h3>{t(locale, "dept.learn")}</h3>
                <Link href={localePath(locale, "/learn")}>{t(locale, "home.openLearn")}</Link>
              </div>
            </div>
            <p className="home-spotlight-count">{courses.length} {t(locale, "home.civicCoursesLabel")}</p>
            {courses.length ? (
              <ul className="home-spotlight-list">
                {courses.map((course) => (
                  <li key={String(course.id)}>
                    <Link href={localePath(locale, `/learn/${course.slug}`)}>{String(course.title)}</Link>
                    <p>{String(course.description || "").slice(0, 110)}{String(course.description || "").length > 110 ? "…" : ""}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                locale={locale}
                className="home-spotlight-empty-state"
                title={t(locale, "home.noLearn")}
                hint={t(locale, "home.noLearnHint")}
                createHref="/learn"
                createLabel={t(locale, "home.openLearn")}
              />
            )}
          </article>
        </div>
      </section>

      <section className="home-surface reveal">
        <div>
          <SectionHeading title={t(locale, "home.inView")} summary={t(locale, "home.inViewNote")} className="home-section-head" titleClassName="text-4xl" />
          <ViewRail cards={heroScenes} locale={locale} />
        </div>
        {slides.length ? <TopFive stories={slides} title={edition.editorial ? t(locale, "home.topStories") : t(locale, "home.latestWires")} /> : (
          <p className="home-empty text-sm">{t(locale, "home.noTop")}</p>
        )}
      </section>

      <section className="surface-news home-pad reveal">
        <div className="home-section-head">
          <h2 className="font-serif text-4xl text-forest dark:text-cloud">{t(locale, "home.latestNews")}</h2>
          <Link className="text-sm font-semibold text-emerald" href={localePath(locale, "/news")}>{t(locale, "home.openNewsroom")}</Link>
        </div>
        <div className="news-spread">
          {lead ? (
            <a className="news-lead lift" href={lead.href}>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#E7D7B1]">{lead.category} · {lead.source}</p>
              <p className="mt-3 font-serif text-4xl leading-tight text-white md:text-5xl">{lead.headline}</p>
              <p className="mt-4 text-sm text-[#DCE2EA]">{lead.published ? lead.published.slice(0, 16).replace("T", " ") : t(locale, "home.timeFromSource")} · {t(locale, "home.openOriginal")}</p>
            </a>
          ) : <p className="news-lead text-sm">{t(locale, "home.waitingFeed")}</p>}
          <ul className="news-side">
            {rest.slice(0, 3).map((item) => (
              <li key={item.key}>
                <a className="news-row lift" href={item.href}>
                  <span className="news-kicker">{item.category}</span>
                  <span className="font-serif text-xl leading-snug">{item.headline}</span>
                  <span className="text-xs text-[#5e6b7c]">{item.source} · {item.published ? item.published.slice(0, 16).replace("T", " ") : t(locale, "home.timeFromSource")}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="range-band reveal">
        <img src={heroScenes[0].src} alt="" />
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#DCE2EA]">{t(locale, "home.rangeKicker")}</p>
          <h2 className="mt-2 font-serif text-4xl text-white md:text-5xl">{t(locale, "home.rangeTitle")}</h2>
          <p className="mt-3 max-w-xl text-[#F4F6F9]">{t(locale, "home.rangeBody")}</p>
          {edition.local.length ? <ul className="mt-4 space-y-2">{edition.local.map((item) => <li key={item.key}><a className="font-semibold text-white" href={item.href}>{item.headline}</a></li>)}</ul> : <p className="mt-3 text-sm text-[#DCE2EA]">{t(locale, "home.noLocal")}</p>}
          <Link className="cine-chip mt-4 inline-flex" href={localePath(locale, "/history/rustenburg")}>{t(locale, "home.readStory")}</Link>
        </div>
      </section>

      <section className="reveal">
        <div className="home-section-head">
          <h2 className="font-serif text-3xl text-forest dark:text-cloud">{t(locale, "home.explore")}</h2>
        </div>
        <div className="explore-grid">
          {explore.map(([href, label, note, icon]) => (
            <Link key={href} className="explore-tile lift" href={localePath(locale, href)}>
              <ExploreIcon name={icon} />
              <span>
                <span className="block text-sm font-semibold">{t(locale, label)}</span>
                <span className="block text-xs leading-4 text-[#4c5968]">{t(locale, note)}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="home-trio reveal">
        <div className="panel-work lift">
          <div className="mb-3 flex items-baseline justify-between"><h2 className="font-serif text-3xl">{t(locale, "home.work")}</h2><Link href={localePath(locale, "/jobs")}>{t(locale, "home.allJobs")}</Link></div>
          {city.jobs.length ? (
            <ul className="space-y-3">{city.jobs.slice(0, 3).map((job) => <li key={String(job.id)}><Link className="font-semibold" href={localePath(locale, `/jobs/${job.id}`)}>{String(job.title)}</Link></li>)}</ul>
          ) : <p>{t(locale, "home.noJobs")}</p>}
        </div>
        <div className="panel-live lift">
          <div className="mb-3 flex items-baseline justify-between"><h2 className="font-serif text-3xl">{t(locale, "home.thisWeek")}</h2><Link href={localePath(locale, "/events")}>{t(locale, "dept.events")}</Link></div>
          {city.events.length ? (
            <ul className="space-y-3">{city.events.slice(0, 3).map((event) => <li key={String(event.id)}><Link className="font-semibold" href={localePath(locale, `/events/${event.slug}`)}>{String(event.title)}</Link><p className="text-sm">{String(event.venue || "")}</p></li>)}</ul>
          ) : <p>{t(locale, "home.noEvents")}</p>}
          {city.businesses.length ? <ul className="mt-4 space-y-2">{city.businesses.slice(0, 2).map((business) => <li key={String(business.id)}><Link href={localePath(locale, `/business/${business.slug}`)}>{String(business.name)}</Link></li>)}</ul> : <p className="mt-4 text-sm">{t(locale, "home.noBusiness")}</p>}
        </div>
        <aside className="panel-ad lift">
          <p className="text-xs font-semibold uppercase tracking-[0.16em]">{t(locale, "home.ad")}</p>
          {ad && typeof ad.destination_url === "string" ? (
            <a href={ad.destination_url}>
              <p className="mt-3 text-xs font-semibold uppercase tracking-[0.14em]">{t(locale, "sponsored")}</p>
              {typeof ad.media_url === "string" && ad.media_url ? <img className="mt-3 h-28 w-full rounded-xl object-cover" src={ad.media_url} alt={String(ad.alt_text || ad.title || t(locale, "sponsored"))} /> : null}
              <p className="mt-3 font-serif text-2xl">{String(ad.title || t(locale, "sponsored"))}</p>
            </a>
          ) : (
            <>
              <p className="mt-3 font-serif text-2xl">{t(locale, "home.adOpen")}</p>
              <p className="mt-2 text-sm">{t(locale, "home.adEmpty")}</p>
              <Link className="mt-4 inline-block font-semibold" href={localePath(locale, "/advertising")}>{t(locale, "home.advertise")}</Link>
            </>
          )}
        </aside>
      </section>

      <section className="reveal">
        <div className="home-section-head">
          <h2 className="font-serif text-3xl text-forest dark:text-cloud">{t(locale, "home.discoverMore")}</h2>
        </div>
        <div className="explore-grid">
          {more.map(([href, label, icon]) => (
            <Link key={href} className="explore-tile lift" href={localePath(locale, href)}>
              <ExploreIcon name={icon} />
              <span className="text-sm font-semibold">{t(locale, label)}</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

function uniqueTicketEvents(rows: Array<Record<string, unknown>>) {
  const events = new Map<string, { id: string; title: string; slug: string; venue: string; fromPrice: string }>();
  for (const row of rows) {
    if (!row.ticket_id) continue;
    const id = String(row.id);
    const existing = events.get(id);
    const price = typeof row.price_cents === "number" ? formatMoney(row.price_cents) : "";
    if (!existing) {
      events.set(id, {
        id,
        title: String(row.title || ""),
        slug: String(row.slug || ""),
        venue: String(row.venue || ""),
        fromPrice: price,
      });
    } else if (price && !existing.fromPrice) {
      existing.fromPrice = price;
    }
  }
  return [...events.values()];
}

const shortcuts: Array<[string, MessageKey]> = [
  ["/news", "dept.news"],
  ["/business", "nav.business"],
  ["/opportunities", "nav.opportunities"],
  ["/weekend", "home.openWeekend"],
  ["/submit", "home.openSubmit"],
  ["/map", "nav.explore"],
];

const destinations: Array<[string, MessageKey, MessageKey, string]> = [
  ["/business", "ex.business", "ex.business.note", "business"],
  ["/events", "ex.events", "ex.events.note", "events"],
  ["/opportunities", "ex.opportunities", "ex.opportunities.note", "work"],
  ["/calendar", "ex.calendar", "ex.calendar.note", "events"],
  ["/weekend", "ex.weekend", "ex.weekend.note", "places"],
  ["/property", "ex.property", "ex.property.note", "property"],
  ["/marketplace", "ex.market", "ex.market.note", "market"],
  ["/submit", "nav.submissionCentre", "ex.submit.note", "community"],
];

const explore: Array<[string, MessageKey, MessageKey, string]> = [
  ["/news", "ex.news", "ex.news.note", "news"],
  ["/business", "ex.business", "ex.business.note", "business"],
  ["/marketplace", "ex.market", "ex.market.note", "market"],
  ["/jobs", "ex.work", "ex.work.note", "work"],
  ["/events", "ex.events", "ex.events.note", "events"],
  ["/property", "ex.property", "ex.property.note", "property"],
  ["/learn", "ex.learn", "ex.learn.note", "learn"],
  ["/map", "ex.places", "ex.places.note", "places"],
  ["/food", "ex.food", "ex.food.note", "food"],
  ["/community", "ex.community", "ex.community.note", "community"],
  ["/history/rustenburg", "ex.heritage", "ex.heritage.note", "heritage"],
  ["/tools", "ex.tools", "ex.tools.note", "tools"],
];

const more: Array<[string, MessageKey, string]> = [
  ["/watch", "ex.watch", "watch"],
  ["/sports", "ex.sports", "events"],
  ["/tourism", "ex.tourism", "places"],
  ["/notices", "ex.notices", "story"],
  ["/radio", "ex.radio", "news"],
  ["/safetrack", "nav.safetrack", "safety"],
  ["/desks", "nav.cityDesks", "community"],
];
