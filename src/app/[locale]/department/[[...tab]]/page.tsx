import Link from "next/link";
import { notFound } from "next/navigation";
import { localePath, t } from "@/lib/i18n";
import { divisionForSlug, divisions } from "@/lib/divisions";
import { sectionBySlug } from "@/lib/sections";
import { Field, HiddenLocale, Notice, PageIntro, button, control } from "@/components/chrome";
import { EmptyState } from "@/components/ui/EmptyState";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { StatusPill } from "@/components/ui/StatusPill";
import { DeskSwitcher } from "@/components/desk-switcher";
import { newsCategories } from "@/server/editorial";
import { businessCategories } from "@/server/commerce";
import { moduleByKey, moduleKeyForSection } from "@/server/city";
import { ARTICLE_REACTIONS } from "@/lib/reactions";
import {
  assignedSections,
  coverageBySection,
  departmentAnalyticsSnapshot,
  deskItems,
  deskStoryReport,
  manageableSections,
} from "@/server/departments";
import { all } from "@/server/db";
import { currentUser } from "@/server/session";
import { deskPublishAction, signInAction } from "@/server/actions";

export const metadata = { robots: { index: false, follow: false } };

function isDraftStatus(status: string): boolean {
  return status === "draft" || status === "in_review" || status === "changes_requested" || status === "pending";
}

function isPublishedStatus(status: string): boolean {
  return status === "published";
}

export default async function DepartmentPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; tab?: string[] }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale, tab } = await params;
  const query = await searchParams;
  const user = await currentUser();

  if (!user) {
    return (
      <div className="mx-auto max-w-lg">
        <PageIntro
          locale={locale}
          title="Content desk login"
          summary="For the people who keep Rustenburg Today informative — headlines, department updates and the main public pages."
        />
        <Notice error={query.error} notice={query.notice} />
        <form action={signInAction} className="mt-4 space-y-3 rounded-2xl bg-white p-5 dark:bg-white/5">
          <HiddenLocale locale={locale} />
          <input type="hidden" name="next" value={localePath(locale, "/department")} />
          <Field label={t(locale, "email")}><input name="email" type="email" autoComplete="username" required className={control} /></Field>
          <Field label={t(locale, "password")}><input name="password" type="password" autoComplete="current-password" required className={control} /></Field>
          <button className={button}>{t(locale, "signIn")}</button>
          <p className="text-sm"><Link href={localePath(locale, "/auth/forgot")}>{t(locale, "forgot")}</Link></p>
        </form>
      </div>
    );
  }

  const mine = user.roles.includes("administrator") || user.roles.includes("editor")
    ? manageableSections()
    : assignedSections(user.id);
  if (!mine.length) {
    return (
      <div className="surface-dashboard desk-overview space-y-6 p-4 md:p-6">
        <PageIntro locale={locale} title="Content desk" summary="This account is not assigned to a department yet." />
        <EmptyState
          locale={locale}
          title="No department assignment"
          hint="Ask an administrator to assign you under Admin → Departments (or Assign all desks for a central login). Auth is fine — this account simply has zero department_assignments rows."
        />
      </div>
    );
  }

  const active = tab?.[0];
  const coverageRows = coverageBySection();
  const coverageMap = new Map(coverageRows.map((row) => [row.section_slug, row.editors]));
  const deskCards = mine
    .map((slug) => {
      const section = sectionBySlug(slug);
      if (!section) return null;
      const division = divisionForSlug(slug);
      return {
        slug,
        label: t(locale, section.titleKey),
        division: division ? t(locale, division.labelKey) : "Other desks",
        divisionId: division?.id || "other",
        editors: coverageMap.get(slug) ?? 0,
      };
    })
    .filter(Boolean) as Array<{ slug: string; label: string; division: string; divisionId: string; editors: number }>;

  if (!active) {
    const orderedDivisions = [
      ...divisions.map((division) => ({ id: division.id, label: t(locale, division.labelKey) })),
      { id: "other", label: "Other desks" },
    ];
    let overviewPublished = 0;
    let overviewDrafts = 0;
    for (const slug of mine) {
      for (const item of deskItems(user.id, slug)) {
        const status = String(item.status || "");
        if (isPublishedStatus(status)) overviewPublished += 1;
        else if (isDraftStatus(status)) overviewDrafts += 1;
      }
    }
    const coveredMine = deskCards.filter((desk) => desk.editors > 0).length;
    return (
      <div className="surface-dashboard desk-overview space-y-7 p-4 md:space-y-8 md:p-6">
        <PageIntro
          locale={locale}
          title="Your content desks"
          summary={`${user.displayName} · ${mine.length} department${mine.length === 1 ? "" : "s"} on this login. Switch desks without signing out — each workspace keeps its own stories and records.`}
        />
        <Notice error={query.error} notice={query.notice === "staff-created" ? "Staff account created. One-time password is in data/." : query.notice} />
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Desk summary">
          <div className="glass-card space-y-2 p-4">
            <StatusPill tone="brand">Desks</StatusPill>
            <p className="font-serif text-3xl text-forest dark:text-cloud">{mine.length}</p>
          </div>
          <div className="glass-card space-y-2 p-4">
            <StatusPill tone={coveredMine === mine.length ? "accent" : "warn"}>Coverage</StatusPill>
            <p className="font-serif text-3xl text-forest dark:text-cloud">
              {coveredMine}/{mine.length}
            </p>
            <p className="text-xs text-muted">Assigned editors from department_assignments</p>
          </div>
          <div className="glass-card space-y-2 p-4">
            <StatusPill tone={overviewDrafts ? "champagne" : "neutral"}>Drafts</StatusPill>
            <p className="font-serif text-3xl text-forest dark:text-cloud">{overviewDrafts}</p>
            <p className="text-xs text-muted">Your deskItems still in draft or review</p>
          </div>
          <div className="glass-card space-y-2 p-4">
            <StatusPill tone={overviewPublished ? "accent" : "neutral"}>Published</StatusPill>
            <p className="font-serif text-3xl text-forest dark:text-cloud">{overviewPublished}</p>
            <p className="text-xs text-muted">Your deskItems live on the public site</p>
          </div>
        </section>
        <p className="max-w-2xl text-sm">Department accounts own the live content for this website. Publish what residents should see on the home page and section pages. Actions stay attributed to {user.displayName}.</p>
        <div className="space-y-8">
          {orderedDivisions.map((division) => {
            const cards = deskCards.filter((desk) => desk.divisionId === division.id);
            if (!cards.length) return null;
            return (
              <section key={division.id}>
                <SectionHeading title={division.label} as="h2" />
                <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {cards.map((desk) => (
                    <li key={desk.slug}>
                      <Link className="glass-card lift block space-y-2 px-4 py-5 transition" href={localePath(locale, `/department/${desk.slug}`)}>
                        <strong className="font-serif text-2xl text-forest dark:text-cloud">{desk.label}</strong>
                        <p className="text-sm text-muted">Publish headlines and updates for /{desk.slug}</p>
                        <StatusPill tone={desk.editors ? "accent" : "warn"}>
                          {desk.editors} editor{desk.editors === 1 ? "" : "s"}
                        </StatusPill>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      </div>
    );
  }

  if (!mine.includes(active) || !sectionBySlug(active)) notFound();
  const meta = sectionBySlug(active)!;
  const items = deskItems(user.id, active);
  const report = deskStoryReport(user, active);
  const analytics = departmentAnalyticsSnapshot(user, active);
  const moduleKey = moduleKeyForSection(active);
  const totalViews = report.reduce((sum, row) => sum + row.views, 0);
  const totalReactions = report.reduce((sum, row) => sum + row.reactions, 0);
  const deskEditors = coverageMap.get(active) ?? 0;
  const storyPublished = report.filter((row) => isPublishedStatus(row.status)).length;
  const storyDrafts = report.filter((row) => isDraftStatus(row.status)).length;
  const recordPublished = items.filter((item) => item.kind !== "story" && isPublishedStatus(String(item.status || ""))).length;
  const recordDrafts = items.filter((item) => item.kind !== "story" && isDraftStatus(String(item.status || ""))).length;
  const publishedCount = storyPublished + recordPublished;
  const draftCount = storyDrafts + recordDrafts;

  return (
    <div className="surface-dashboard desk-overview space-y-7 p-4 md:space-y-8 md:p-6">
      <PageIntro locale={locale} title={`${t(locale, meta.titleKey)} content desk`} summary={`${user.displayName} · keep /${active} informative for the public site.`} />
      <Notice error={query.error} notice={query.notice === "published" ? "Published on the public department page." : query.notice === "draft" ? "Saved as a draft." : query.notice === "staff-created" ? "Staff account created. One-time password is in data/." : query.notice} />
      <p className="text-sm"><Link className="font-semibold text-emerald" href={localePath(locale, "/department")}>All content desks</Link></p>
      <DeskSwitcher
        locale={locale}
        active={active}
        desks={deskCards.map(({ slug, label, division }) => ({ slug, label, division }))}
      />
      <section className="grid gap-3 sm:grid-cols-3" aria-label="Desk counts">
        <div className="glass-card space-y-2 p-4">
          <StatusPill tone={deskEditors ? "accent" : "warn"}>Coverage</StatusPill>
          <p className="font-serif text-3xl text-forest dark:text-cloud">{deskEditors}</p>
          <p className="text-xs text-muted">Editors assigned to /{active}</p>
        </div>
        <div className="glass-card space-y-2 p-4">
          <StatusPill tone={draftCount ? "champagne" : "neutral"}>Drafts</StatusPill>
          <p className="font-serif text-3xl text-forest dark:text-cloud">{draftCount}</p>
          <p className="text-xs text-muted">From deskStoryReport / deskItems — zeros stay zero</p>
        </div>
        <div className="glass-card space-y-2 p-4">
          <StatusPill tone={publishedCount ? "accent" : "neutral"}>Published</StatusPill>
          <p className="font-serif text-3xl text-forest dark:text-cloud">{publishedCount}</p>
          <p className="text-xs text-muted">Live department stories or your desk records</p>
        </div>
      </section>
      <p className="text-sm">What you publish here appears on <Link className="font-semibold text-emerald" href={localePath(locale, `/${active}`)}>/{active}</Link>. SAnews wires keep feeding News separately.</p>
      <div className="grid gap-8 lg:grid-cols-2">
        <section className="space-y-8">
          <div className="glass-card space-y-2 p-5">
            <SectionHeading title="Story update" as="h2" summary={`Headline, picture and story for the ${t(locale, meta.titleKey)} page.`} />
            <StoryUpdateForm locale={locale} section={active} />
          </div>
          <div className="glass-card space-y-2 p-5">
            <SectionHeading title="Department records" as="h2" />
            {active === "news" ? <p className="text-sm">Use the story update above for news headlines. SAnews wires stay on the public News page automatically.</p> : null}
            {active === "jobs" ? <JobsDeskForm locale={locale} /> : null}
            {active === "events" ? <EventsDeskForm locale={locale} /> : null}
            {active === "learn" ? <LearnDeskForm locale={locale} /> : null}
            {active === "business" ? <BusinessDeskForm locale={locale} /> : null}
            {moduleKey ? <ModuleDeskForm locale={locale} section={active} moduleKey={moduleKey} /> : null}
            {!["news", "jobs", "events", "learn", "business"].includes(active) && !moduleKey ? (
              <p className="mt-3 text-sm">Use the public create form for this desk: <Link className="font-semibold" href={localePath(locale, `/${active}/new`)}>/{active}/new</Link></p>
            ) : null}
          </div>
        </section>
        <section className="space-y-8">
          <div className="glass-card space-y-3 p-5">
            <SectionHeading
              title="Department analytics"
              as="h2"
              summary={`Only /${active} page_view paths and this desk’s article.view_count. Platform-wide admin analytics stay on Admin → Finance.`}
            />
            {!analytics.available ? (
              <p className="text-sm text-muted">analytics_events table is not present.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                <StatusPill tone="champagne">{analytics.pageViews7Days} page views · 7d</StatusPill>
                <StatusPill tone="champagne">{analytics.pageViews30Days} page views · 30d</StatusPill>
                <StatusPill tone="brand">{analytics.articleViews} article views</StatusPill>
                <StatusPill tone="neutral">{analytics.publishedStories} published stories</StatusPill>
              </div>
            )}
            <p className="text-xs text-muted">Zeros stay zero — other desks’ traffic is never mixed in.</p>
          </div>
          <div className="glass-card space-y-3 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <SectionHeading
                title="Story report"
                as="h2"
                summary={`Views and Facebook-style reactions for ${t(locale, meta.titleKey)} department stories.`}
              />
              <a className={button} href={`/api/v1/desk/report?section=${encodeURIComponent(active)}`}>Download CSV</a>
            </div>
            <div className="flex flex-wrap gap-2">
              <StatusPill tone="neutral">{report.length} {report.length === 1 ? "story" : "stories"}</StatusPill>
              <StatusPill tone="champagne">{totalViews} views</StatusPill>
              <StatusPill tone="brand">{totalReactions} reactions</StatusPill>
            </div>
            {report.length ? (
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-black/10 text-xs uppercase tracking-wide text-muted dark:border-white/10">
                      <th className="py-2 pr-3 font-semibold">Story</th>
                      <th className="py-2 pr-3 font-semibold">Views</th>
                      <th className="py-2 pr-3 font-semibold">Reactions</th>
                      <th className="py-2 font-semibold">Breakdown</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.map((row) => (
                      <tr key={row.id} className="border-b border-black/5 align-top dark:border-white/10">
                        <td className="py-3 pr-3">
                          <Link className="font-semibold text-emerald" href={localePath(locale, `/news/${row.slug}`)}>{row.title}</Link>
                          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                            <StatusPill tone={isPublishedStatus(row.status) ? "accent" : isDraftStatus(row.status) ? "champagne" : "neutral"}>
                              {row.status}
                            </StatusPill>
                            <span>{row.author}{row.publishedAt ? ` · ${row.publishedAt.slice(0, 10)}` : ""}</span>
                          </p>
                        </td>
                        <td className="py-3 pr-3">{row.views}</td>
                        <td className="py-3 pr-3">{row.reactions}</td>
                        <td className="py-3">
                          <span className="flex flex-wrap gap-2">
                            {ARTICLE_REACTIONS.filter((item) => row.counts[item.id] > 0).map((item) => (
                              <span key={item.id} title={item.label}>{item.glyph} {row.counts[item.id]}</span>
                            ))}
                            {!row.reactions ? <span className="text-muted">None yet</span> : null}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                locale={locale}
                title="No department stories yet"
                hint="Publish a story update to start the report. Counts stay at zero until real articles exist."
              />
            )}
          </div>
          <div className="glass-card space-y-3 p-5">
            <SectionHeading title="Your updates" as="h2" summary="Items attributed to this login for the active desk." />
            {items.length ? (
              <ul className="space-y-2">
                {items.map((item) => {
                  const status = String(item.status || "");
                  return (
                    <li key={String(item.id)} className="flex gap-3 rounded-xl bg-white/70 px-3 py-2 text-sm dark:bg-white/5">
                      {item.image ? <img src={String(item.image)} alt="" className="h-14 w-20 rounded-lg object-cover" /> : null}
                      <div className="space-y-1">
                        <strong>{String(item.title)}</strong>
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusPill tone={isPublishedStatus(status) ? "accent" : isDraftStatus(status) ? "champagne" : "neutral"}>
                            {status || "unknown"}
                          </StatusPill>
                          <span className="text-xs text-muted">
                            {String(item.updated_at || "").slice(0, 16)}
                            {item.kind === "story" ? ` · ${Number(item.views) || 0} views` : ""}
                          </span>
                        </div>
                        {item.kind === "story" && item.slug ? <Link className="font-semibold text-emerald" href={localePath(locale, `/news/${item.slug}`)}>Open story</Link> : null}
                        {item.kind !== "story" && item.slug ? <Link className="font-semibold text-emerald" href={localePath(locale, `/${active}/${item.slug}`)}>Open</Link> : null}
                        {item.kind !== "story" && !item.slug ? <Link className="font-semibold text-emerald" href={localePath(locale, `/${active}/${item.id}`)}>Open</Link> : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState
                locale={locale}
                title="Nothing from this account yet"
                hint="Story updates and department records you publish appear here. Empty means you have not filed anything on this desk."
              />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function StoryUpdateForm({ locale, section }: { locale: string; section: string }) {
  return (
    <form action={deskPublishAction} className="mt-4 space-y-3" encType="multipart/form-data">
      <HiddenLocale locale={locale} />
      <input type="hidden" name="section" value={section} />
      <input type="hidden" name="intent" value="story" />
      {section === "news" ? (
        <Field label={t(locale, "category")}>
          <select name="category" className={control}>{newsCategories().map((category) => <option key={category.slug} value={category.slug}>{category.name}</option>)}</select>
        </Field>
      ) : null}
      <Field label={t(locale, "language")}>
        <select name="language" className={control} defaultValue={locale}>
          <option value="en">English</option>
          <option value="tn">Setswana</option>
          <option value="af">Afrikaans</option>
        </select>
      </Field>
      <Field label="Headline"><input name="headline" required className={control} placeholder="Clear headline for the page" /></Field>
      <Field label="Summary"><textarea name="summary" required className={control} placeholder="One or two sentences under the headline" /></Field>
      <Field label="Story"><textarea name="body" required rows={8} className={control} placeholder="Full story update" /></Field>
      <Field label="Picture"><input name="image" type="file" accept="image/jpeg,image/png,image/webp,image/gif" required className={control} /></Field>
      <Field label="Video link">
        <input name="videoUrl" className={control} placeholder="https://www.youtube.com/watch?v=… or Vimeo" />
      </Field>
      <p className="text-sm text-muted">Optional. Paste a YouTube or Vimeo https link. The platform plays the hosted video; it does not store raw video files.</p>
      <button className={button}>Publish story update</button>
    </form>
  );
}

function JobsDeskForm({ locale }: { locale: string }) {
  return (
    <form action={deskPublishAction} className="mt-4 space-y-3">
      <HiddenLocale locale={locale} />
      <input type="hidden" name="section" value="jobs" />
      <Field label={t(locale, "title")}><input name="title" required className={control} /></Field>
      <Field label={t(locale, "description")}><textarea name="description" required className={control} /></Field>
      <Field label={t(locale, "category")}>
        <select name="jobType" className={control}>{["full-time", "part-time", "temporary", "casual", "internship", "learnership", "government", "youth", "volunteer"].map((type) => <option key={type}>{type}</option>)}</select>
      </Field>
      <Field label="Opportunity kind">
        <select name="jobKind" className={control}>{["job", "volunteer", "internship", "learnership", "apprenticeship", "bursary"].map((kind) => <option key={kind} value={kind}>{kind}</option>)}</select>
      </Field>
      <Field label="Closing date"><input name="closing" type="date" className={control} /></Field>
      <button className={button}>Publish on Jobs</button>
    </form>
  );
}

function EventsDeskForm({ locale }: { locale: string }) {
  return (
    <form action={deskPublishAction} className="mt-4 space-y-3">
      <HiddenLocale locale={locale} />
      <input type="hidden" name="section" value="events" />
      <Field label={t(locale, "title")}><input name="title" required className={control} /></Field>
      <Field label={t(locale, "description")}><textarea name="description" required className={control} /></Field>
      <Field label={t(locale, "category")}><input name="category" required className={control} defaultValue="community" /></Field>
      <Field label="Start"><input name="start" type="datetime-local" required className={control} /></Field>
      <Field label="Venue"><input name="venue" className={control} /></Field>
      <button className={button}>Publish on Events</button>
    </form>
  );
}

function BusinessDeskForm({ locale }: { locale: string }) {
  return (
    <form action={deskPublishAction} className="mt-4 space-y-3">
      <HiddenLocale locale={locale} />
      <input type="hidden" name="section" value="business" />
      <Field label={t(locale, "name")}><input name="name" required className={control} /></Field>
      <Field label={t(locale, "description")}><textarea name="description" required className={control} /></Field>
      <Field label={t(locale, "category")}>
        <select name="category" className={control}>{businessCategories().map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}</select>
      </Field>
      <Field label={t(locale, "phone")}><input name="phone" className={control} /></Field>
      <Field label="Address"><input name="address" className={control} /></Field>
      <Field label="Website"><input name="website" className={control} /></Field>
      <button className={button}>Publish on Business</button>
    </form>
  );
}

function LearnDeskForm({ locale }: { locale: string }) {
  return (
    <form action={deskPublishAction} className="mt-4 space-y-3">
      <HiddenLocale locale={locale} />
      <input type="hidden" name="section" value="learn" />
      <Field label={t(locale, "title")}><input name="title" required className={control} /></Field>
      <Field label={t(locale, "description")}><textarea name="description" required className={control} /></Field>
      <Field label={t(locale, "price")}><input name="price" className={control} placeholder="0" /></Field>
      <p className="text-sm">A course stays a draft until you add a lesson and publish it from Learn.</p>
      <button className={button}>Save course draft</button>
    </form>
  );
}

function ModuleDeskForm({ locale, section, moduleKey }: { locale: string; section: string; moduleKey: string }) {
  const spec = moduleByKey(moduleKey);
  const locations = all<{ slug: string; name: string }>("SELECT slug, name FROM locations WHERE active = 1 ORDER BY name");
  return (
    <form action={deskPublishAction} className="mt-4 space-y-3">
      <HiddenLocale locale={locale} />
      <input type="hidden" name="section" value={section} />
      <input type="hidden" name="module" value={moduleKey} />
      {spec.fields.map((field) => (
        <Field key={field.column} label={field.column.replaceAll("_", " ")}>
          {field.type === "textarea" ? <textarea name={field.column} className={control} required={field.required} /> : null}
          {field.type === "select" ? <select name={field.column} className={control}>{field.options?.map((option) => <option key={option}>{option}</option>)}</select> : null}
          {field.type === "location" ? <select name={field.column} className={control}><option value="">—</option>{locations.map((place) => <option key={place.slug} value={place.slug}>{place.name}</option>)}</select> : null}
          {field.type !== "textarea" && field.type !== "select" && field.type !== "location" ? <input name={field.column} className={control} required={field.required} /> : null}
        </Field>
      ))}
      {spec.consent ? <label className="flex gap-2 text-sm"><input type="checkbox" name="consent" value="yes" /> Consent is confirmed where this notice needs it.</label> : null}
      <button className={button}>Publish on {t(locale, sectionBySlug(section)!.titleKey)}</button>
    </form>
  );
}
