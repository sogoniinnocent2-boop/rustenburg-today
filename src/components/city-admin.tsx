import { Field, HiddenLocale, Money, button, control } from "@/components/chrome";
import { EmptyState } from "@/components/ui/EmptyState";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { StatusPill } from "@/components/ui/StatusPill";
import { cityDeskAction, departmentAction, mediaLibraryAction, moderateAction, planAction } from "@/server/actions";
import { listPendingPosts } from "@/server/community";
import { homepageBlocks, licencesDue, listSources, reviewQueue } from "@/server/citydesk";
import { listAssets } from "@/server/media-library";
import { coverageBySection, listAssignments, manageableSections } from "@/server/departments";
import { sourceDiversityReport } from "@/server/multisource";
import { getMainEditorialStory, listEligibleMainEditorialArticles, listMainEditorialSlots, previewMainEditorial } from "@/server/newsedition";
import { ContentCms } from "@/components/content-cms";
import { localePath, t } from "@/lib/i18n";
import { sectionBySlug } from "@/lib/sections";
import { listPlans } from "@/server/commercial";
import { all } from "@/server/db";
import { analyticsSnapshot, financeSnapshot, type FinanceSnapshot } from "@/server/finance";
import {
  getPayoutBankProfileSummary,
  listOwedPayoutObligations,
  listPayoutAuditHistory,
  listRefundRequestedTickets,
  paymentModeSources,
  paymentProviderStatus,
  payoutBalanceSummary,
  reconcilePayoutObligation,
} from "@/server/payments";
import { editorialCalendarSnapshot } from "@/server/editorial";
import { platformReadiness } from "@/server/editorial-readiness";
import { currentUser } from "@/server/session";

export const adminTabs = ["dashboard", "cms", "news", "ingest", "coverage", "editorial", "planner", "hero", "topfive", "media", "reports", "finance", "complaints", "jobs", "ads", "radio", "homepage", "weather", "departments", "readiness"];

export const adminDeskLinks = [
  ["cms", "Content"],
  ["news", "News sources"],
  ["ingest", "Ingestion"],
  ["coverage", "Source coverage"],
  ["editorial", "Wire review"],
  ["planner", "Editorial planner"],
  ["hero", "Main story"],
  ["topfive", "Top five"],
  ["media", "Photographs"],
  ["reports", "Community reports"],
  ["finance", "Finance"],
  ["complaints", "Complaints"],
  ["jobs", "Vacancies"],
  ["ads", "Advertising rules"],
  ["radio", "Radio"],
  ["homepage", "Homepage"],
  ["weather", "Weather note"],
  ["departments", "Departments"],
  ["readiness", "Readiness"],
];

export async function CityAdmin({
  locale,
  active,
  query,
  previewId,
  status,
  department,
  page,
  editId,
}: {
  locale: string;
  active: string;
  query?: string;
  previewId?: string;
  status?: string;
  department?: string;
  page?: number;
  editId?: string;
}) {
  return (
    <div className="space-y-6">
      <nav className="flex flex-wrap gap-2 text-sm" aria-label="City desks">
        {adminDeskLinks.map(([key, label]) => <a key={key} className={`rounded-full px-3 py-1 ${active === key ? "bg-[#101827] text-[#F5F7FA]" : "bg-white"}`} href={`/${locale}/admin/${key}`}>{label}</a>)}
      </nav>
      {active === "cms" ? <ContentCms locale={locale} status={status} q={query} department={department} page={page} editId={editId} /> : null}
      {active === "news" ? <SourceForm locale={locale} /> : null}
      {active === "ingest" ? <IngestList locale={locale} /> : null}
      {active === "coverage" ? <CoverageDesk /> : null}
      {active === "editorial" ? <EditorialQueue locale={locale} /> : null}
      {active === "planner" ? <EditorialPlanner locale={locale} /> : null}
      {active === "hero" ? <MainEditorialDesk locale={locale} query={query} previewId={previewId} /> : null}
      {active === "topfive" ? <TopForm locale={locale} /> : null}
      {active === "media" ? <MediaDesk locale={locale} /> : null}
      {active === "reports" ? <ReporterQueue locale={locale} /> : null}
      {active === "finance" ? await FinanceDesk({ locale }) : null}
      {active === "complaints" ? <ComplaintList /> : null}
      {active === "jobs" ? <VacancyForm locale={locale} /> : null}
      {active === "ads" ? <AdRules /> : null}
      {active === "radio" ? <RadioForm locale={locale} /> : null}
      {active === "homepage" ? <HomeBlocks locale={locale} /> : null}
      {active === "weather" ? <WeatherForm locale={locale} /> : null}
      {active === "departments" ? <DepartmentsDesk locale={locale} /> : null}
      {active === "readiness" ? <ReadinessDesk locale={locale} /> : null}
    </div>
  );
}

function ReadinessDesk({ locale }: { locale: string }) {
  const snap = platformReadiness();
  const empty = snap.sections.filter((row) => row.status === "empty");
  const filled = snap.sections.filter((row) => row.status === "has_content");
  return (
    <div className="space-y-6">
      <SectionHeading
        title="Platform readiness"
        summary="Live SQLite inventory — empty means empty. Use this desk to prioritise real publishing and staffing."
      />
      <div className="flex flex-wrap gap-2">
        <StatusPill tone={snap.hero.hasLiveMainEditorial ? "brand" : "warn"}>{snap.hero.hasLiveMainEditorial ? "Main editorial live" : "Main editorial empty"}</StatusPill>
        <StatusPill tone={snap.withContent ? "accent" : "warn"}>{snap.withContent} sections with content</StatusPill>
        <StatusPill tone={snap.empty ? "warn" : "brand"}>{snap.empty} sections empty</StatusPill>
        <StatusPill tone={snap.desksUnassigned.length ? "warn" : "brand"}>{snap.desksUnassigned.length} desks unstaffed</StatusPill>
      </div>
      <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-6 text-sm">
        <p className="glass-card p-4"><span className="block text-xs uppercase tracking-wide text-muted">Drafts</span><span className="font-serif text-3xl">{snap.drafts}</span></p>
        <p className="glass-card p-4"><span className="block text-xs uppercase tracking-wide text-muted">Pending review</span><span className="font-serif text-3xl">{snap.pendingSubmissions.total}</span></p>
        <p className="glass-card p-4"><span className="block text-xs uppercase tracking-wide text-muted">Business claims</span><span className="font-serif text-3xl">{snap.pendingClaims}</span></p>
        <p className="glass-card p-4"><span className="block text-xs uppercase tracking-wide text-muted">Upcoming events</span><span className="font-serif text-3xl">{snap.upcomingEvents}</span></p>
        <p className="glass-card p-4"><span className="block text-xs uppercase tracking-wide text-muted">Public notices</span><span className="font-serif text-3xl">{snap.publishedNotices}</span></p>
        <p className="glass-card p-4"><span className="block text-xs uppercase tracking-wide text-muted">Live offers</span><span className="font-serif text-3xl">{snap.liveOffers}</span></p>
      </div>
      <p className="text-sm text-muted">
        Pending breakdown: articles {snap.pendingSubmissions.articles}, businesses {snap.pendingSubmissions.businesses}, products {snap.pendingSubmissions.products}, jobs {snap.pendingSubmissions.jobs}, events {snap.pendingSubmissions.events}, notices {snap.pendingSubmissions.modules}, claims {snap.pendingSubmissions.claims}.
      </p>
      {snap.hero.headline ? <p className="text-sm">Featured story: <strong>{snap.hero.headline}</strong></p> : <p className="text-sm text-muted">Set a Main Editorial story under Admin → Main story when an original is ready.</p>}
      <p className="text-sm">
        Featured business of the week: {snap.featuredBusiness ? "yes (featured=1)" : "none — feature a published business deliberately; random listings are not auto-promoted."}
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="glass-card p-4">
          <h3 className="font-serif text-2xl">Empty public sections</h3>
          <ul className="mt-3 space-y-1 text-sm">
            {empty.length ? empty.map((row) => (
              <li key={row.slug}>
                <a className="font-semibold" href={`/${locale}/${row.slug}`}>/{row.slug}</a>
                <span className="text-muted"> — {row.source}</span>
              </li>
            )) : <li className="text-muted">Every surveyed section has published content.</li>}
          </ul>
        </section>
        <section className="glass-card p-4">
          <h3 className="font-serif text-2xl">Desks without staff</h3>
          <ul className="mt-3 space-y-1 text-sm">
            {snap.desksUnassigned.length ? snap.desksUnassigned.map((row) => (
              <li key={row.section_slug}>
                <a className="font-semibold" href={`/${locale}/admin/departments`}>{deskLabel(locale, row.section_slug)}</a>
                <span className="text-muted"> — 0 assignments</span>
              </li>
            )) : <li className="text-muted">Every manageable desk has at least one assignment.</li>}
          </ul>
        </section>
      </div>
      <section className="glass-card p-4">
        <h3 className="font-serif text-2xl">Sections with content ({filled.length})</h3>
        <ul className="mt-3 grid gap-1 text-sm md:grid-cols-2">
          {filled.map((row) => (
            <li key={row.slug}>
              <a className="font-semibold" href={`/${locale}/${row.slug}`}>/{row.slug}</a>
              <span className="text-muted"> — {row.publishedCount}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function deskLabel(locale: string, slug: string): string {
  const section = sectionBySlug(slug);
  return section ? t(locale, section.titleKey) : slug;
}

function DepartmentsDesk({ locale }: { locale: string }) {
  const rows = listAssignments();
  const choices = manageableSections();
  const coverage = coverageBySection();
  const missing = coverage.filter((row) => row.editors === 0).map((row) => row.section_slug);
  const people = new Map<string, { user_id: string; email: string; display_name: string; sections: typeof rows }>();
  for (const row of rows) {
    const existing = people.get(row.user_id);
    if (existing) existing.sections.push(row);
    else people.set(row.user_id, { user_id: row.user_id, email: row.email, display_name: row.display_name, sections: [row] });
  }
  return (
    <div className="space-y-6">
      <SectionHeading
        title="Department staffing"
        as="h2"
        summary={`${choices.length} manageable desks. One account can hold every desk — do not invent ${choices.length} separate passwords unless you truly need dedicated logins.`}
      />
      {missing.length ? (
        <div className="glass-card space-y-2 border border-[color-mix(in_srgb,var(--warn)_35%,transparent)] p-4 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill tone="warn">{missing.length} unassigned</StatusPill>
            <p className="font-semibold">
              {missing.length} department{missing.length === 1 ? "" : "s"} still need a staff assignment
            </p>
          </div>
          <p className="text-muted">
            Prefer <strong>Assign all desks</strong> for a central editor, or assign one desk at a time. Creating staff is optional and only for people who need their own login.
          </p>
          <p className="font-mono text-xs leading-relaxed">{missing.map((slug) => deskLabel(locale, slug)).join(" · ")}</p>
        </div>
      ) : (
        <div className="glass-card space-y-2 p-4 text-sm">
          <StatusPill tone="accent">Coverage complete</StatusPill>
          <p className="font-semibold">All {choices.length} manageable desks have at least one assigned editor.</p>
          <p className="text-muted">Coverage is many-to-many: one login can hold every desk, and each desk can have several editors.</p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <form action={departmentAction} className="glass-card space-y-3 p-4">
          <SectionHeading
            title="Create department staff"
            as="h3"
            summary="Creates one account, assigns one starting desk, and writes a one-time password under data/. Leave password blank to auto-generate."
          />
          <HiddenLocale locale={locale} />
          <input type="hidden" name="intent" value="create" />
          <Field label="Full name">
            <input name="displayName" required placeholder="Full name" className={control} autoComplete="name" />
          </Field>
          <Field label="Work email">
            <input name="email" type="email" required placeholder="work@example.com" className={control} autoComplete="email" />
          </Field>
          <Field label="Starting department">
            <select name="section" required className={control} defaultValue="">
              <option value="" disabled>
                Choose a desk
              </option>
              {choices.map((slug) => (
                <option key={slug} value={slug}>
                  {deskLabel(locale, slug)} ({slug})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Optional password (min 10, letter + number)">
            <input name="password" type="password" minLength={10} placeholder="Leave blank to auto-generate" className={control} autoComplete="new-password" />
          </Field>
          <button className={button}>Create and assign</button>
        </form>

        <form action={departmentAction} className="glass-card space-y-3 p-4">
          <SectionHeading
            title="Assign another department"
            as="h3"
            summary="Add one more desk to an existing login without creating a second account."
          />
          <HiddenLocale locale={locale} />
          <input type="hidden" name="intent" value="assign" />
          <Field label="Existing account email">
            <input name="email" type="email" required placeholder="editor@example.com" className={control} autoComplete="email" />
          </Field>
          <Field label="Department">
            <select name="section" required className={control} defaultValue="">
              <option value="" disabled>
                Choose a desk
              </option>
              {choices.map((slug) => (
                <option key={slug} value={slug}>
                  {deskLabel(locale, slug)} ({slug})
                </option>
              ))}
            </select>
          </Field>
          <button className={button}>Assign department</button>
        </form>

        <form action={departmentAction} className="glass-card space-y-3 p-4 lg:col-span-2">
          <SectionHeading
            title="Assign all desks to one account"
            as="h3"
            summary={`Gives an existing login every manageable workspace (${choices.length} desks). Does not create a password or invent ${choices.length} staff rows.`}
          />
          <HiddenLocale locale={locale} />
          <input type="hidden" name="intent" value="assign-all" />
          <Field label="Existing account email">
            <input name="email" type="email" required placeholder="editor@example.com" className={control} autoComplete="email" />
          </Field>
          <button className={button}>Assign all {choices.length} desks</button>
        </form>
      </div>

      <section className="glass-card space-y-3 p-4">
        <SectionHeading title="Desk coverage" as="h3" summary="Editor counts from department_assignments joined to active users." />
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {coverage.map((row) => (
            <li key={row.section_slug} className="rounded-xl bg-white/70 px-3 py-2 text-sm dark:bg-white/5">
              <p className="font-semibold">{deskLabel(locale, row.section_slug)}</p>
              <p className="text-xs text-muted">{row.section_slug}</p>
              <StatusPill tone={row.editors ? "accent" : "warn"} className="mt-2">
                {row.editors} editor{row.editors === 1 ? "" : "s"}
              </StatusPill>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <SectionHeading title="Assigned people" as="h3" summary="Revoke removes one desk; department_editor role drops only when the person has none left." />
        {people.size ? (
          <ul className="space-y-3">
            {[...people.values()].map((person) => (
              <li key={person.user_id} className="glass-card space-y-2 px-4 py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold">
                    {person.display_name} · {person.email}
                  </p>
                  <StatusPill tone="brand">
                    {person.sections.length} desk{person.sections.length === 1 ? "" : "s"}
                  </StatusPill>
                </div>
                <ul className="space-y-2">
                  {person.sections.map((row) => (
                    <li key={`${row.user_id}-${row.section_slug}`} className="flex flex-wrap items-center justify-between gap-3">
                      <span>
                        <strong>{deskLabel(locale, row.section_slug)}</strong>
                        <span className="text-muted"> · {row.section_slug} · assigned {row.created_at.slice(0, 10)}</span>
                      </span>
                      <form action={departmentAction}>
                        <HiddenLocale locale={locale} />
                        <input type="hidden" name="intent" value="revoke" />
                        <input type="hidden" name="userId" value={row.user_id} />
                        <input type="hidden" name="section" value={row.section_slug} />
                        <button className={button}>Revoke</button>
                      </form>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            locale={locale}
            title="No department assignments yet"
            hint="Use Assign all desks for a central editor, or create staff only when someone needs a dedicated login."
          />
        )}
      </section>
    </div>
  );
}

function MediaDesk({ locale }: { locale: string }) {
  const assets = listAssets();
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form action={mediaLibraryAction} className="space-y-3 rounded-2xl bg-white p-4 dark:bg-white/5">
        <h2 className="font-serif text-2xl">Record a photograph</h2>
        <p className="text-sm">A file is stored as pending until the owner, the permission and a description are approved. Nothing is scraped.</p>
        <HiddenLocale locale={locale} />
        <input type="hidden" name="intent" value="register" />
        <input name="file" type="file" accept="image/jpeg,image/png,image/webp" required className={control} />
        <input name="owner" required placeholder="Copyright owner" className={control} />
        <input name="credit" required placeholder="Credit line" className={control} />
        <input name="alt" required placeholder="What the photograph shows" className={control} />
        <input name="source" placeholder="Source URL, if there is one" className={control} />
        <select name="licence" className={control} defaultValue="commissioned">
          <option value="commissioned">Commissioned by Rustenburg Today</option>
          <option value="licensed_stock">Licensed stock</option>
          <option value="official_reuse">Official reuse permitted</option>
          <option value="owner_upload">Uploaded by the owner</option>
          <option value="partner_feed">Licensed partner feed</option>
        </select>
        <input name="acquired" type="date" required className={control} />
        <input name="expires" type="date" className={control} />
        <button className={button}>Save for review</button>
      </form>
      <ul className="space-y-3">
        {assets.length ? assets.map((asset) => (
          <li key={String(asset.id)} className="rounded-2xl bg-white p-4 text-sm dark:bg-white/5">
            <p className="font-semibold">{String(asset.credit)}</p>
            <p>{String(asset.owner_name)} · {String(asset.licence_basis)} · {String(asset.status)}</p>
            <p>{String(asset.alt_text)}</p>
            <p>{asset.placement ? `Placed: ${String(asset.placement)}` : "Not placed on a page."}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {asset.status === "pending" ? (
                <>
                  <form action={mediaLibraryAction}><HiddenLocale locale={locale} /><input type="hidden" name="intent" value="decide" /><input type="hidden" name="id" value={String(asset.id)} /><input type="hidden" name="decision" value="approve" /><button className={button}>Approve</button></form>
                  <form action={mediaLibraryAction}><HiddenLocale locale={locale} /><input type="hidden" name="intent" value="decide" /><input type="hidden" name="id" value={String(asset.id)} /><input type="hidden" name="decision" value="reject" /><button className={button}>Reject</button></form>
                </>
              ) : null}
              {asset.status === "approved" ? (
                <>
                  <form action={mediaLibraryAction}><HiddenLocale locale={locale} /><input type="hidden" name="intent" value="place" /><input type="hidden" name="id" value={String(asset.id)} /><button className={button}>Use on the homepage</button></form>
                  <form action={mediaLibraryAction}><HiddenLocale locale={locale} /><input type="hidden" name="intent" value="decide" /><input type="hidden" name="id" value={String(asset.id)} /><input type="hidden" name="decision" value="withdraw" /><button className={button}>Withdraw</button></form>
                </>
              ) : null}
            </div>
          </li>
        )) : <li className="text-sm">No photograph is on file.</li>}
      </ul>
    </div>
  );
}

function ReporterQueue({ locale }: { locale: string }) {
  const posts = listPendingPosts();
  if (!posts.length) return <p className="text-sm">No community report is waiting.</p>;
  return (
    <ul className="space-y-3">
      {posts.map((post) => (
        <li key={post.id} className="rounded-2xl bg-white p-4 text-sm dark:bg-white/5">
          <p className="uppercase text-[#1d4e89]">{post.post_type} · {post.display_name}</p>
          <p className="mt-2 whitespace-pre-wrap">{post.body}</p>
          <div className="mt-3 flex gap-2">
            <form action={moderateAction}><HiddenLocale locale={locale} /><input type="hidden" name="kind" value="post" /><input type="hidden" name="id" value={post.id} /><input type="hidden" name="approve" value="yes" /><button className={button}>Publish</button></form>
            <form action={moderateAction}><HiddenLocale locale={locale} /><input type="hidden" name="kind" value="post" /><input type="hidden" name="id" value={post.id} /><input type="hidden" name="approve" value="no" /><button className={button}>Remove</button></form>
          </div>
        </li>
      ))}
    </ul>
  );
}

function PayoutObligationsDesk({ locale, finance }: { locale: string; finance: FinanceSnapshot }) {
  const owed = listOwedPayoutObligations(40);
  const auditRows = listPayoutAuditHistory(12);
  return (
    <section className="glass-card space-y-3 p-4 text-sm">
      <h2 className="font-serif text-2xl">Seller / organiser payouts owed</h2>
      <p className="text-muted">
        Honest obligation stubs after verified marketplace or ticket payment. Nothing here is auto-paid —
        mark paid_offline only after an offline transfer. Count {finance.owedPayoutObligations.count} · net{" "}
        <Money cents={finance.owedPayoutObligations.netCents} /> · gross{" "}
        <Money cents={finance.owedPayoutObligations.grossCents} />. Paystack Transfer stays 501 until
        PAYSTACK_TRANSFERS_ENABLED is authorised.
      </p>
      {owed.length ? (
        <ul className="space-y-3">
          {owed.map((row) => {
            const bank = getPayoutBankProfileSummary(row.beneficiary_user_id);
            const balance = payoutBalanceSummary(row.beneficiary_user_id);
            const link = reconcilePayoutObligation(row.id);
            return (
            <li key={row.id} className="rounded-2xl border border-black/5 p-3 dark:border-white/10">
              <p>
                {row.reference_type} · {row.reference_id.slice(0, 8)}… · beneficiary {row.beneficiary_user_id.slice(0, 8)}…
              </p>
              <p>
                Gross <Money cents={row.gross_cents} /> · fee <Money cents={row.fee_cents} /> · net{" "}
                <Money cents={row.net_cents} /> · {row.status}
              </p>
              <p className="text-muted">
                Reconcile: {link.ok ? "OK" : "FAIL"} — {link.reason}
              </p>
              <p className="text-muted">
                Beneficiary owed net <Money cents={balance.owedNetCents} /> · {balance.offlineEligibilityReason}
              </p>
              <p className="text-muted">
                {bank
                  ? `Bank on file: ${bank.bank_name} · ${bank.account_name} · ****${bank.account_last4}${bank.bank_code ? ` · code ${bank.bank_code}` : ""} · ${bank.kyc_status === "reviewed_offline" ? "reviewed offline" : "unverified"} — offline EFT only; no Paystack Transfer`
                  : "No payout bank profile on file for this beneficiary — collect details before offline EFT"}
              </p>
              {bank && bank.kyc_status !== "reviewed_offline" ? (
                <form action={planAction} className="mt-2 flex flex-wrap items-end gap-2">
                  <HiddenLocale locale={locale} />
                  <input type="hidden" name="intent" value="payout_bank_review" />
                  <input type="hidden" name="return" value="/admin/finance" />
                  <input type="hidden" name="userId" value={row.beneficiary_user_id} />
                  <input name="notes" placeholder="Bank review note (required)" required className={control} />
                  <button className={button}>Mark bank reviewed offline</button>
                </form>
              ) : null}
              <form action={planAction} className="mt-2 flex flex-wrap items-end gap-2">
                <HiddenLocale locale={locale} />
                <input type="hidden" name="intent" value="payout_offline" />
                <input type="hidden" name="return" value="/admin/finance" />
                <input type="hidden" name="id" value={row.id} />
                <input name="notes" placeholder="Audit note (required)" required className={control} />
                <button className={button}>Mark paid offline</button>
              </form>
            </li>
            );
          })}
        </ul>
      ) : (
        <p>0 owed payout obligations.</p>
      )}
      <div className="border-t border-black/5 pt-3 dark:border-white/10">
        <p className="font-semibold">Recent payout audit</p>
        {auditRows.length ? (
          <ul className="mt-2 space-y-1 text-xs text-muted">
            {auditRows.map((row) => (
              <li key={row.id}>
                {row.created_at.slice(0, 19).replace("T", " ")} · {row.action} · {row.resource_id.slice(0, 8)}…
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-muted">No payout audit rows yet.</p>
        )}
      </div>
    </section>
  );
}

function TicketRefundsDesk({ locale }: { locale: string }) {
  const rows = listRefundRequestedTickets(40);
  return (
    <section className="glass-card space-y-3 p-4 text-sm">
      <h2 className="font-serif text-2xl">Ticket refunds requested</h2>
      <p className="text-muted">
        Buyer tickets in refund_requested. Mark processed offline after the bank/provider refund — links into payments.requestRefund
        then markRefundProcessed. Multi-seat orders may refund a proportional share only (PARTIAL until a provider refund API exists).
      </p>
      {rows.length ? (
        <ul className="space-y-3">
          {rows.map((row) => (
            <li key={row.id} className="rounded-2xl border border-black/5 p-3 dark:border-white/10">
              <p>
                {row.event_title} · code {row.code} · order {row.order_id.slice(0, 8)}… · qty {row.quantity} ·{" "}
                <Money cents={row.amount_cents} />
              </p>
              <form action={planAction} className="mt-2 flex flex-wrap items-end gap-2">
                <HiddenLocale locale={locale} />
                <input type="hidden" name="intent" value="ticket_refund_offline" />
                <input type="hidden" name="return" value="/admin/finance" />
                <input type="hidden" name="code" value={row.code} />
                <input name="notes" placeholder="Audit note (required)" required className={control} />
                <button className={button}>Mark refund processed offline</button>
              </form>
            </li>
          ))}
        </ul>
      ) : (
        <p>0 refund-requested tickets.</p>
      )}
    </section>
  );
}

async function FinanceDesk({ locale }: { locale: string }) {
  const user = await currentUser();
  if (!user) return <p className="text-sm">Sign in required.</p>;
  let finance;
  let analytics;
  try {
    finance = financeSnapshot(user);
    analytics = analyticsSnapshot(user);
  } catch {
    return <p className="text-sm" role="alert">Finance aggregates need admin.access.</p>;
  }
  const plans = listPlans("all");
  const provider = paymentProviderStatus();
  const modes = paymentModeSources();
  return (
    <div className="space-y-6">
      <section className="glass-card space-y-3 p-4 text-sm">
        <h2 className="font-serif text-2xl">Payment provider</h2>
        <p>
          Provider: {provider.provider} · checkout {provider.enabled ? "enabled" : "disabled"} · effective mode:{" "}
          {modes.effective}
        </p>
        <p className="text-muted">
          Secret key: {provider.secretKeyConfigured ? "set" : "missing"} · public key:{" "}
          {provider.publicKeyConfigured ? "set" : "missing"} · webhook signing secret (whsec_):{" "}
          {provider.webhookSigningSecretConfigured ? "set" : "missing"}
        </p>
        <p className="text-muted">
          Mode sources — env PAYMENT_MODE: {modes.env || "unset"} · desk setting: {modes.desk}
          {modes.envOverridesDesk ? " · env overrides desk" : ""}
        </p>
        <p className="text-muted">{provider.reason}</p>
        <p className="text-muted">
          Credentials come from environment variables (values never shown here). This form only flips the desk payment_mode
          setting; when PAYMENT_MODE is set on Railway it wins. Live charges need type LIVE confirmation — sandbox is the
          safe staging choice.
        </p>
        <form action={planAction} className="grid max-w-xl gap-2">
          <HiddenLocale locale={locale} />
          <input type="hidden" name="intent" value="payment_mode" />
          <input type="hidden" name="return" value="/admin/finance" />
          <label className="grid gap-1">
            <span>desk payment_mode {modes.envOverridesDesk ? "(overridden by env until PAYMENT_MODE is cleared)" : ""}</span>
            <select name="payment_mode" className={control} defaultValue={modes.desk} disabled={modes.envOverridesDesk}>
              <option value="disabled">disabled</option>
              <option value="sandbox">sandbox</option>
              <option value="live">live</option>
            </select>
          </label>
          <label className="grid gap-1">
            <span>Type LIVE only when enabling live mode</span>
            <input name="confirmLive" className={control} placeholder="leave blank for disabled/sandbox" autoComplete="off" />
          </label>
          <button className={button}>Update payment_mode</button>
        </form>
      </section>
      <section className="glass-card space-y-2 p-4 text-sm">
        <h2 className="font-serif text-2xl">Verified payments</h2>
        <p className="text-muted">Real aggregates from the payments table only. Zeros mean none are on file.</p>
        {finance.verifiedPayments.length ? (
          finance.verifiedPayments.map((line) => (
            <p key={line.reference_type}>
              {line.reference_type}: {line.payments} verified · <Money cents={line.cents} />
            </p>
          ))
        ) : (
          <p>0 verified payments.</p>
        )}
      </section>
      <section className="glass-card space-y-2 p-4 text-sm">
        <h2 className="font-serif text-2xl">Refunds</h2>
        <p>
          Requested: {finance.refunds.requested.count} · <Money cents={finance.refunds.requested.cents} />
        </p>
        <p>
          Processed: {finance.refunds.processed.count} · <Money cents={finance.refunds.processed.cents} />
        </p>
      </section>
      <TicketRefundsDesk locale={locale} />
      <section className="glass-card space-y-2 p-4 text-sm">
        <h2 className="font-serif text-2xl">Subscriptions by audience / status</h2>
        {finance.subscriptionsByAudienceStatus.length ? (
          finance.subscriptionsByAudienceStatus.map((row) => (
            <p key={`${row.audience}-${row.status}`}>
              {row.audience} · {row.status}: {row.count}
            </p>
          ))
        ) : (
          <p>0 subscriptions.</p>
        )}
      </section>
      <section className="glass-card space-y-2 p-4 text-sm">
        <h2 className="font-serif text-2xl">Unpaid</h2>
        <p>Marketplace orders unpaid: {finance.unpaidOrders}</p>
        <p>Ticket orders unpaid: {finance.unpaidTicketOrders}</p>
        <p>Abandoned marketplace orders (&gt;24h unpaid): {finance.abandonedOrders}</p>
        <p>Abandoned ticket holds (&gt;15m unpaid or released): {finance.abandonedTicketHolds}</p>
        <p>Subscriptions expiring within 7 days: {finance.expiringSubscriptions.length}</p>
      </section>
      <PayoutObligationsDesk locale={locale} finance={finance} />
      <section className="glass-card space-y-3 p-4 text-sm">
        <h2 className="font-serif text-2xl">Commission and fees</h2>
        <p>
          marketplace_commission_bps: {finance.marketplaceCommissionBps}
        </p>
        <p>
          ticket_service_fee_bps: {finance.ticketServiceFeeBps}
        </p>
        <p className="text-muted">{finance.marketplaceCommissionNote}</p>
        <form action={planAction} className="grid max-w-xl gap-2">
          <HiddenLocale locale={locale} />
          <input type="hidden" name="intent" value="fees" />
          <input type="hidden" name="return" value="/admin/finance" />
          <label className="grid gap-1">
            <span>marketplace_commission_bps</span>
            <input
              name="marketplace_commission_bps"
              required
              inputMode="numeric"
              pattern="\d+"
              defaultValue={String(finance.marketplaceCommissionBps)}
              className={control}
            />
          </label>
          <label className="grid gap-1">
            <span>ticket_service_fee_bps</span>
            <input
              name="ticket_service_fee_bps"
              required
              inputMode="numeric"
              pattern="\d+"
              defaultValue={String(finance.ticketServiceFeeBps)}
              className={control}
            />
          </label>
          <button className={button}>Save fee settings</button>
        </form>
      </section>
      <section className="glass-card space-y-3 p-4 text-sm">
        <h2 className="font-serif text-2xl">Package management</h2>
        <p className="text-muted">Set listed prices and upsert plan packages with entitlements JSON. Requires admin.access.</p>
        <div className="rounded-2xl border border-black/5 p-3 dark:border-white/10">
          <p className="font-semibold">Live subscription counts by plan</p>
          {finance.subscriptionsByPlan.length ? (
            <ul className="mt-2 space-y-1">
              {finance.subscriptionsByPlan.map((row) => (
                <li key={`${row.plan_code}-${row.status}`}>
                  {row.plan_code} · {row.name} · {row.audience} · {row.status}: {row.count}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-muted">0 active, unpaid, or preview subscriptions.</p>
          )}
        </div>
        <form action={planAction} className="grid max-w-xl gap-2">
          <HiddenLocale locale={locale} />
          <input type="hidden" name="intent" value="price" />
          <input type="hidden" name="return" value="/admin/finance" />
          <select name="plan" className={control}>
            {plans.map((plan) => (
              <option key={plan.code} value={plan.code}>
                {plan.name} ({plan.audience}) · {plan.price_cents}c
              </option>
            ))}
          </select>
          <input name="cents" required placeholder="New monthly price in cents" className={control} />
          <button className={button}>Update listed price</button>
        </form>
        <form action={planAction} className="grid max-w-xl gap-2 border-t border-black/5 pt-3 dark:border-white/10">
          <HiddenLocale locale={locale} />
          <input type="hidden" name="intent" value="upsert" />
          <input type="hidden" name="return" value="/admin/finance" />
          <input name="plan" required placeholder="Plan code" className={control} />
          <input name="name" required placeholder="Plan name" className={control} />
          <select name="audience" className={control} defaultValue="business">
            <option value="personal">Personal</option>
            <option value="business">Business</option>
            <option value="school">School</option>
          </select>
          <input name="rank" required type="number" min={0} max={100} placeholder="Rank" className={control} />
          <input name="cents" required placeholder="Monthly price in cents" className={control} />
          <input name="annualCents" placeholder="Annual price in cents (optional)" className={control} />
          <textarea name="summary" required placeholder="Summary" className={control} rows={3} />
          <textarea
            name="entitlements"
            className={control}
            rows={3}
            placeholder='Entitlements JSON e.g. {"quotes":true,"feature_property":true,"family_slots":3}'
            defaultValue="{}"
          />
          <button className={button}>Upsert plan package</button>
        </form>
        <form action={planAction} className="grid max-w-xl gap-2 border-t border-black/5 pt-3 dark:border-white/10">
          <HiddenLocale locale={locale} />
          <input type="hidden" name="intent" value="entitlements" />
          <input type="hidden" name="return" value="/admin/finance" />
          <select name="plan" className={control}>
            {plans.map((plan) => (
              <option key={`ent-${plan.code}`} value={plan.code}>
                {plan.name} ({plan.audience})
              </option>
            ))}
          </select>
          <textarea
            name="entitlements"
            required
            className={control}
            rows={3}
            placeholder='{"quotes":true,"feature_deal":true,"feature_property":true}'
          />
          <button className={button}>Replace plan entitlements</button>
        </form>
        <ul className="space-y-1 text-xs text-muted">
          {plans.map((plan) => (
            <li key={`pkg-${plan.code}`}>
              <strong>{plan.code}</strong> · rank {plan.rank} · {plan.price_cents}c · {plan.entitlements_json}
            </li>
          ))}
        </ul>
      </section>
      <section className="glass-card space-y-2 p-4 text-sm">
        <h2 className="font-serif text-2xl">Analytics events</h2>
        {!analytics.available ? (
          <p>analytics_events table is not present.</p>
        ) : (
          <>
            <p className="text-muted">
              Real aggregates from analytics_events only (server logPageView + privacy-conscious /api/v1/analytics/collect).
              Zeros mean no events are on file — figures are never fabricated.
            </p>
            <p>page_view style · last 7 days: {analytics.pageViews7Days} · last 30 days: {analytics.pageViews30Days}</p>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <p className="font-semibold">Last 7 days by event_name</p>
                {analytics.last7Days.length ? analytics.last7Days.map((row) => <p key={`7-${row.event_name}`}>{row.event_name}: {row.count}</p>) : <p>0</p>}
              </div>
              <div>
                <p className="font-semibold">Last 30 days by event_name</p>
                {analytics.last30Days.length ? analytics.last30Days.map((row) => <p key={`30-${row.event_name}`}>{row.event_name}: {row.count}</p>) : <p>0</p>}
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function SourceForm({ locale }: { locale: string }) {
  return (
    <form action={cityDeskAction} className="glass-card grid gap-2 p-4 md:grid-cols-2">
      <HiddenLocale locale={locale} />
      <input type="hidden" name="intent" value="source" />
      <input type="hidden" name="return" value="/admin/news" />
      <input name="name" required placeholder="Source name" className={control} />
      <input name="publisher" required placeholder="Publisher" className={control} />
      <input name="feedUrl" placeholder="https:// feed address" className={control} />
      <select name="kind" className={control}><option value="rss">RSS</option><option value="atom">Atom</option><option value="official">Official site</option><option value="official_emergency">Official emergency feed</option><option value="partner">Licensed partner</option><option value="submission">Submission desk</option></select>
      <select name="region" className={control}>
        <option value="rustenburg">Rustenburg</option>
        <option value="north-west">North West</option>
        <option value="national">National</option>
        <option value="africa">Africa</option>
        <option value="international">International</option>
        <option value="business">Business</option>
        <option value="education">Education</option>
        <option value="sport">Sport</option>
        <option value="health">Health</option>
        <option value="technology">Technology</option>
        <option value="agriculture">Agriculture</option>
        <option value="tourism">Tourism</option>
        <option value="notices">Notices</option>
        <option value="community">Community</option>
        <option value="traffic">Traffic</option>
      </select>
      <select name="permitted" className={control}><option value="headline_link">Headline and link only</option><option value="licensed_summary">Licensed short summary</option><option value="none">No reuse</option></select>
      <input name="category" placeholder="Category slug" className={control} defaultValue="local-news" />
      <textarea name="rights" required placeholder="What this publisher permits us to store" className={control} />
      <fieldset className="md:col-span-2 space-y-2 text-sm">
        <legend className="font-semibold">Map to departments</legend>
        <p className="text-muted">Choose sections this source may feed. Leave empty to keep it unmapped until an editor assigns it.</p>
        <div className="flex flex-wrap gap-3">
          {["news", "business", "sports", "health", "technology", "agriculture", "notices", "voice", "support"].map((slug) => (
            <label key={slug} className="inline-flex items-center gap-2">
              <input type="checkbox" name="departments" value={slug} />
              /{slug}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="text-sm"><input type="checkbox" name="breaking" value="yes" /> Official emergency feed may publish non-sensitive items</label>
      <button className={button}>Save paused source</button>
    </form>
  );
}

function IngestList({ locale }: { locale: string }) {
  const sources = listSources();
  if (!sources.length) return <p>No sources saved. A feed is not fetched until an editor activates it.</p>;
  return (
    <ul className="space-y-2">
      {sources.map((source) => (
        <li key={String(source.id)} className="glass-card p-4 text-sm">
          <strong>{String(source.name)}</strong> · {String(source.status)} · {String(source.permitted_use)} · {String(source.publisher)}
          {source.last_error ? <p>Last check: {String(source.last_error)}</p> : null}
          <form action={cityDeskAction} className="mt-2 flex flex-wrap gap-2">
            <HiddenLocale locale={locale} />
            <input type="hidden" name="id" value={String(source.id)} />
            <input type="hidden" name="return" value="/admin/ingest" />
            <button name="intent" value="ingest" className={button}>Fetch feed</button>
          </form>
          <form action={cityDeskAction} className="mt-2 flex gap-2">
            <HiddenLocale locale={locale} />
            <input type="hidden" name="intent" value="source-status" />
            <input type="hidden" name="id" value={String(source.id)} />
            <input type="hidden" name="return" value="/admin/ingest" />
            <button name="status" value="active" className={button}>Activate</button>
            <button name="status" value="paused" className={button}>Pause</button>
          </form>
        </li>
      ))}
    </ul>
  );
}

function CoverageDesk() {
  const report = sourceDiversityReport();
  return (
    <div className="space-y-6">
      <section className="glass-card space-y-2 p-4 text-sm">
        <h2 className="font-serif text-2xl">Source coverage</h2>
        <p>
          {report.totals.active} active sources · {report.totals.items} discovered items · {report.totals.failed} with errors · {report.totals.stale} stale (no success in 24h).
          SAnews is one source among several. Feeds store headline, permitted summary and original link only.
        </p>
      </section>
      <section className="glass-card p-4">
        <h3 className="font-serif text-xl">Departments</h3>
        <ul className="mt-3 space-y-2 text-sm">
          {report.departments.map((row) => (
            <li key={String(row.section)} className="flex flex-wrap justify-between gap-2 border-b border-black/5 py-2 dark:border-white/10">
              <span><strong>/{String(row.section)}</strong></span>
              <span>
                {Number(row.activeSources)} active source{Number(row.activeSources) === 1 ? "" : "s"} · {Number(row.published)} published
                {row.empty ? " · needs coverage" : ""}
                {row.singleSource ? " · only one source" : ""}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className="glass-card p-4">
        <h3 className="font-serif text-xl">Sources</h3>
        <ul className="mt-3 space-y-2 text-sm">
          {report.sources.map((source) => (
            <li key={String(source.id)}>
              <strong>{String(source.name)}</strong> · {String(source.publisher)} · {String(source.status)} · discovered {String(source.discovered)} · published {String(source.published)}
              <p className="text-muted">Departments: {String(source.departments || "none")}{source.last_error ? ` · error: ${String(source.last_error)}` : ""}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function EditorialQueue({ locale }: { locale: string }) {
  const rows = reviewQueue();
  if (!rows.length) return <p>No stories are waiting. Discovered items stay here until an editor publishes them.</p>;
  return (
    <ul className="space-y-2">
      {rows.map((row) => (
        <li key={String(row.id)} className="glass-card flex flex-wrap items-center justify-between gap-2 p-4">
          <span>{String(row.headline)} · {String(row.publisher)}{row.sensitive ? " · needs care" : ""}</span>
          <form action={cityDeskAction} className="flex gap-2">
            <HiddenLocale locale={locale} />
            <input type="hidden" name="intent" value="review-item" />
            <input type="hidden" name="id" value={String(row.id)} />
            <input type="hidden" name="return" value="/admin/editorial" />
            <button name="decision" value="publish" className={button}>Publish link</button>
            <button name="decision" value="breaking" className={button}>Mark breaking</button>
            <button name="decision" value="reject" className={button}>Reject</button>
          </form>
        </li>
      ))}
    </ul>
  );
}

function EditorialPlanner({ locale }: { locale: string }) {
  const snap = editorialCalendarSnapshot();
  const section = (
    title: string,
    empty: string,
    rows: Array<{ id: string; title: string; meta: string }>,
    hrefFor: (id: string) => string,
  ) => (
    <section className="space-y-2">
      <SectionHeading title={title} as="h3" />
      {rows.length ? (
        <ul className="space-y-2">
          {rows.map((row) => (
            <li key={row.id} className="glass-card flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
              <span>
                <strong>{row.title}</strong> · {row.meta}
              </span>
              <a className="font-semibold" href={hrefFor(row.id)}>
                Open
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">{empty}</p>
      )}
    </section>
  );
  return (
    <div className="space-y-6">
      <SectionHeading
        title="Editorial planner"
        summary="Live drafts, review queue, scheduled pieces, recent publishes, upcoming events and open notices. Empty lists mean no real records yet — nothing is invented here."
      />
      {section(
        "Drafts",
        "No draft articles.",
        snap.drafts.map((row) => ({ id: row.id, title: row.title, meta: `${row.author} · updated ${row.updated_at.slice(0, 10)}` })),
        (id) => `/${locale}/admin/cms?edit=${id}`,
      )}
      {section(
        "In review",
        "No articles waiting for review.",
        snap.inReview.map((row) => ({ id: row.id, title: row.title, meta: `${row.author} · updated ${row.updated_at.slice(0, 10)}` })),
        (id) => `/${locale}/admin/cms?edit=${id}`,
      )}
      {section(
        "Scheduled",
        "No scheduled articles.",
        snap.scheduled.map((row) => ({ id: row.id, title: row.title, meta: `${row.author} · ${row.scheduled_for.slice(0, 16).replace("T", " ")}` })),
        (id) => `/${locale}/admin/cms?edit=${id}`,
      )}
      {section(
        "Recently published",
        "No published articles yet.",
        snap.publishedRecent.map((row) => ({ id: row.id, title: row.title, meta: `${row.author} · ${row.published_at.slice(0, 10)}` })),
        (id) => `/${locale}/admin/cms?edit=${id}`,
      )}
      {section(
        "Upcoming events",
        "No upcoming published events.",
        snap.upcomingEvents.map((row) => ({ id: row.id, title: row.title, meta: row.start_at.slice(0, 16).replace("T", " ") })),
        () => `/${locale}/events`,
      )}
      {section(
        "Open public notices",
        "No open published notices.",
        snap.openNotices.map((row) => ({ id: row.id, title: row.title, meta: row.published_at ? row.published_at.slice(0, 10) : "published" })),
        () => `/${locale}/notices`,
      )}
      <p className="text-sm">
        Create and edit in <a className="font-semibold" href={`/${locale}/admin/cms`}>Content</a>
        . Feature the homepage story under <a className="font-semibold" href={`/${locale}/admin/hero`}>Main story</a>.
      </p>
    </div>
  );
}

function TopForm({ locale }: { locale: string }) {
  return (
    <form action={cityDeskAction} className="glass-card grid gap-2 p-4">
      <HiddenLocale locale={locale} />
      <input type="hidden" name="intent" value="top-five" />
      <input type="hidden" name="return" value="/admin/topfive" />
      <p className="text-sm">Choose a published story id. Empty positions stay empty.</p>
      <input name="date" type="date" required className={control} />
      <input name="position" type="number" min={1} max={5} required className={control} placeholder="1" />
      <input name="newsItem" className={control} placeholder="News item id" />
      <input name="article" className={control} placeholder="Original article id" />
      <button className={button}>Schedule</button>
    </form>
  );
}

function MainEditorialDesk({ locale, query, previewId }: { locale: string; query?: string; previewId?: string }) {
  const slots = listMainEditorialSlots();
  const live = getMainEditorialStory(null);
  const originals = listEligibleMainEditorialArticles(query || "");
  const preview = previewId ? previewMainEditorial(previewId) : null;
  const liveSlot = slots.find((slot) => String(slot.display_status) === "live");
  return (
    <div className="space-y-6">
      <p className="text-sm">Homepage Main Story Manager. Only published original Rustenburg Today articles are eligible. Removing a placement never deletes the article. External wires cannot be used here.</p>

      <section className="glass-card space-y-3 p-4">
        <h2 className="font-serif text-2xl">Current homepage main story</h2>
        {live ? (
          <div className="flex flex-wrap gap-4">
            {live.image ? <img src={live.image} alt="" className="h-28 w-40 rounded-xl object-cover" /> : null}
            <div className="min-w-0 flex-1">
              <p className="text-xs uppercase tracking-[0.14em] text-emerald">Rustenburg Today original · {live.category}</p>
              <p className="font-serif text-2xl"><a href={localePath(locale, live.href)}>{live.headline}</a></p>
              <p className="text-sm">{[live.author, live.published?.slice(0, 16).replace("T", " ")].filter(Boolean).join(" · ")}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <a className={button} href={localePath(locale, "/")}>Open homepage</a>
                {liveSlot ? (
                  <form action={cityDeskAction} className="space-y-2">
                    <HiddenLocale locale={locale} />
                    <input type="hidden" name="intent" value="main-editorial" />
                    <input type="hidden" name="mode" value="clear" />
                    <input type="hidden" name="slot" value={String(liveSlot.id)} />
                    <input type="hidden" name="return" value="/admin/hero" />
                    <label className="flex gap-2 text-xs text-muted">
                      <input type="checkbox" name="confirm" value="REMOVE" required />
                      Remove from the homepage only. The article stays published.
                    </label>
                    <button className={button} formAction={cityDeskAction}>Remove Main Story</button>
                  </form>
                ) : null}
              </div>
              <p className="mt-2 text-xs text-muted">Removal clears the homepage placement only. The article stays published.</p>
            </div>
          </div>
        ) : (
          <p className="text-sm">No main story is live. The homepage shows the editorial empty state until you add one.</p>
        )}
      </section>

      <form method="get" action={`/${locale}/admin/hero`} className="glass-card flex flex-wrap gap-2 p-4">
        <label className="sr-only" htmlFor="hero-q">Search eligible articles</label>
        <input id="hero-q" name="q" defaultValue={query || ""} placeholder="Search by headline, author or department" className={`${control} max-w-xl`} />
        <button className={button}>Search articles</button>
      </form>

      {preview ? (
        <section className="glass-card space-y-2 p-4">
          <h2 className="font-serif text-2xl">Preview</h2>
          <p className="text-xs uppercase tracking-[0.14em] text-emerald">Rustenburg Today original journalism · {preview.category}</p>
          <p className="font-serif text-3xl">{preview.headline}</p>
          {preview.summary ? <p className="text-sm">{preview.summary}</p> : null}
          <p className="text-sm">{[preview.author, preview.published?.slice(0, 16).replace("T", " ")].filter(Boolean).join(" · ")}</p>
          <form action={cityDeskAction} className="flex flex-wrap gap-2 pt-2">
            <HiddenLocale locale={locale} />
            <input type="hidden" name="intent" value="main-editorial" />
            <input type="hidden" name="return" value="/admin/hero" />
            <input type="hidden" name="article" value={preview.key.replace(/^article:/, "")} />
            <button className={button}>Confirm and publish as Main Story now</button>
          </form>
        </section>
      ) : null}

      <form action={cityDeskAction} className="glass-card grid gap-2 p-4">
        <HiddenLocale locale={locale} />
        <input type="hidden" name="intent" value="main-editorial" />
        <input type="hidden" name="return" value="/admin/hero" />
        <h2 className="font-serif text-2xl">Add or replace Main Story</h2>
        <p className="text-sm">Selecting a story replaces any current national main story for the same scope. Confirm the article is approved original journalism.</p>
        <label className="text-sm font-semibold" htmlFor="main-article">Eligible original article</label>
        <select id="main-article" name="article" required className={control} defaultValue={previewId || ""}>
          <option value="" disabled>Select a published original article</option>
          {originals.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.author} · {item.category}</option>)}
        </select>
        <label className="text-sm font-semibold" htmlFor="main-starts">Starts (leave blank for immediately)</label>
        <input id="main-starts" name="starts" type="datetime-local" className={control} />
        <label className="text-sm font-semibold" htmlFor="main-ends">Ends (optional)</label>
        <input id="main-ends" name="ends" type="datetime-local" className={control} />
        <label className="text-sm font-semibold" htmlFor="main-location">Location scope id (blank = national default)</label>
        <input id="main-location" name="location" className={control} placeholder="Optional location id" />
        <div className="flex flex-wrap gap-2">
          <button className={button}>Save Main Story</button>
        </div>
        <p className="text-xs text-muted">Use Preview on a listed article below before confirming a replacement.</p>
      </form>

      {!originals.length ? <p className="text-sm">No eligible original articles matched this search.</p> : (
        <ul className="space-y-2">
          {originals.slice(0, 12).map((item) => (
            <li key={item.id} className="glass-card flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
              <span>
                <strong>{item.title}</strong>
                {" · "}
                {item.author}
                {" · "}
                {item.category}
                {item.published_at ? ` · ${item.published_at.slice(0, 16).replace("T", " ")}` : ""}
              </span>
              <a className={button} href={`/${locale}/admin/hero?preview=${encodeURIComponent(item.id)}${query ? `&q=${encodeURIComponent(query)}` : ""}`}>Preview</a>
            </li>
          ))}
        </ul>
      )}

      <section className="space-y-2">
        <h2 className="font-serif text-2xl">Main story history</h2>
        {slots.length ? (
          <ul className="space-y-2">
            {slots.map((slot) => (
              <li key={String(slot.id)} className="glass-card flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                <span>
                  <strong>{String(slot.headline)}</strong>
                  {" · "}
                  {String(slot.display_status || slot.status)}
                  {" · "}
                  {slot.location_name ? String(slot.location_name) : "National"}
                  {" · "}
                  {String(slot.starts_at).slice(0, 16).replace("T", " ")}
                  {slot.ends_at ? ` – ${String(slot.ends_at).slice(0, 16).replace("T", " ")}` : ""}
                  {" · "}
                  {String(slot.editor_name)}
                </span>
                <div className="flex flex-wrap gap-2">
                  {String(slot.display_status) === "live" || String(slot.status) === "active" ? (
                    <form action={cityDeskAction}>
                      <HiddenLocale locale={locale} />
                      <input type="hidden" name="intent" value="main-editorial" />
                      <input type="hidden" name="mode" value="clear" />
                      <input type="hidden" name="slot" value={String(slot.id)} />
                      <input type="hidden" name="return" value="/admin/hero" />
                      <button className={button}>Remove</button>
                    </form>
                  ) : null}
                  {String(slot.display_status) === "scheduled" || String(slot.status) === "scheduled" ? (
                    <form action={cityDeskAction}>
                      <HiddenLocale locale={locale} />
                      <input type="hidden" name="intent" value="main-editorial" />
                      <input type="hidden" name="mode" value="cancel" />
                      <input type="hidden" name="slot" value={String(slot.id)} />
                      <input type="hidden" name="return" value="/admin/hero" />
                      <button className={button}>Cancel schedule</button>
                    </form>
                  ) : null}
                  {["cleared", "replaced", "cancelled", "expired"].includes(String(slot.status)) ? (
                    <form action={cityDeskAction}>
                      <HiddenLocale locale={locale} />
                      <input type="hidden" name="intent" value="main-editorial" />
                      <input type="hidden" name="mode" value="restore" />
                      <input type="hidden" name="slot" value={String(slot.id)} />
                      <input type="hidden" name="return" value="/admin/hero" />
                      <button className={button}>Restore as Main Story</button>
                    </form>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm">No Main Story history yet.</p>
        )}
      </section>
    </div>
  );
}

function ComplaintList() {
  const rows = all<Record<string, unknown>>("SELECT kind, subject_type, status, created_at FROM trust_complaints ORDER BY created_at DESC LIMIT 20");
  if (!rows.length) return <p>No copyright, privacy, accuracy or advertising complaints are open.</p>;
  return <ul className="space-y-2">{rows.map((row, index) => <li key={index} className="glass-card p-3 text-sm">{String(row.kind)} · {String(row.subject_type)} · {String(row.status)} · {String(row.created_at).slice(0, 16)}</li>)}</ul>;
}

function VacancyForm({ locale }: { locale: string }) {
  return (
    <form action={cityDeskAction} className="glass-card grid gap-2 p-4">
      <HiddenLocale locale={locale} />
      <input type="hidden" name="intent" value="vacancy" />
      <input type="hidden" name="return" value="/admin/jobs" />
      <input name="id" required placeholder="Job id" className={control} />
      <select name="badge" className={control}><option value="vacancy_confirmed">Vacancy confirmed</option><option value="official_government">Official government vacancy</option></select>
      <textarea name="evidence" required placeholder="How the vacancy and destination were checked" className={control} />
      <input name="destination" placeholder="Official application URL" className={control} />
      <button className={button}>Record vacancy check</button>
    </form>
  );
}

function AdRules() {
  const rows = all<Record<string, unknown>>("SELECT category, rule, note FROM ad_restrictions ORDER BY rule, category");
  return <ul className="space-y-2">{rows.map((row) => <li key={String(row.category)} className="glass-card p-3 text-sm"><strong>{String(row.category)}</strong> · {String(row.rule)} · {String(row.note)}</li>)}</ul>;
}

function RadioForm({ locale }: { locale: string }) {
  const due = licencesDue();
  return (
    <div className="space-y-4">
      <form action={cityDeskAction} className="glass-card grid gap-2 p-4">
        <HiddenLocale locale={locale} />
        <input type="hidden" name="intent" value="licence" />
        <input type="hidden" name="return" value="/admin/radio" />
        <select name="licenceType" className={control}><option value="talk">Original talk clearance</option><option value="icasa">ICASA</option><option value="samro">SAMRO</option><option value="sampra">SAMPRA</option><option value="cleared">Other written clearance</option></select>
        <input name="holder" required placeholder="Licence holder" className={control} />
        <input name="reference" required placeholder="Reference" className={control} />
        <input name="territory" required placeholder="Territory" className={control} defaultValue="South Africa" />
        <input name="starts" type="date" required className={control} />
        <input name="ends" type="date" required className={control} />
        <button className={button}>Save licence record</button>
      </form>
      <form action={cityDeskAction} className="glass-card grid gap-2 p-4">
        <HiddenLocale locale={locale} />
        <input type="hidden" name="intent" value="station" />
        <input type="hidden" name="return" value="/admin/radio" />
        <input name="stream" placeholder="Authorised stream URL" className={control} />
        <button name="status" value="offline" className={button}>Keep offline</button>
        <button name="status" value="on_air" className={button}>Mark on air</button>
      </form>
      {due.length ? <p className="text-sm">Licences ending within 30 days: {due.map((item) => `${item.licence_type} ${item.ends_on}`).join(", ")}</p> : <p className="text-sm">No current licence is inside the 30-day renewal window.</p>}
    </div>
  );
}

function HomeBlocks({ locale }: { locale: string }) {
  const blocks = homepageBlocks();
  return (
    <ul className="space-y-2">
      {blocks.map((block) => (
        <li key={String(block.block_key)} className="glass-card flex items-center justify-between p-3 text-sm">
          <span>{String(block.block_key)}</span>
          <form action={cityDeskAction}>
            <HiddenLocale locale={locale} />
            <input type="hidden" name="intent" value="block" />
            <input type="hidden" name="key" value={String(block.block_key)} />
            <input type="hidden" name="return" value="/admin/homepage" />
            <button name="enabled" value={block.enabled ? "no" : "yes"} className={button}>{block.enabled ? "Hide" : "Show"}</button>
          </form>
        </li>
      ))}
    </ul>
  );
}

function WeatherForm({ locale }: { locale: string }) {
  return (
    <form action={cityDeskAction} className="glass-card grid gap-2 p-4">
      <HiddenLocale locale={locale} />
      <input type="hidden" name="intent" value="weather" />
      <input type="hidden" name="return" value="/admin/weather" />
      <textarea name="summary" required placeholder="Observation copied from the source" className={control} />
      <input name="source" required placeholder="Source name" className={control} />
      <input name="url" placeholder="Source URL" className={control} />
      <input name="observed" type="datetime-local" required className={control} />
      <button className={button}>Record observation</button>
    </form>
  );
}
