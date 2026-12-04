import { notFound, redirect } from "next/navigation";
import { localePath, t } from "@/lib/i18n";
import { Field, HiddenLocale, Money, Notice, PageIntro, button, control } from "@/components/chrome";
import { EmptyState } from "@/components/ui/EmptyState";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { StatusPill } from "@/components/ui/StatusPill";
import { currentUser } from "@/server/session";
import { all, get } from "@/server/db";
import { backupAction, moderateAction, reviewNewsAction } from "@/server/actions";
import { CityAdmin, adminDeskLinks, adminTabs } from "@/components/city-admin";
import { modules } from "@/server/city";
import { coverageBySection } from "@/server/departments";
import { adminOverviewAggregates } from "@/server/admin-overview";
import { paymentProviderStatus } from "@/server/payments";
import { listOpenBusinessClaims } from "@/server/commerce";

export const metadata = { robots: { index: false, follow: false } };

function humanizeAdminNotice(notice?: string, count?: string, total?: string): string | undefined {
  if (!notice) return undefined;
  if (notice === "staff-created") return "Department staff account created. One-time password file is under data/ — share it securely and ask them to change it under Account → Security.";
  if (notice === "assigned") return "Department assignment saved.";
  if (notice === "assigned-all") {
    const added = count ? Number(count) : NaN;
    const desks = total ? Number(total) : NaN;
    if (Number.isFinite(added) && Number.isFinite(desks)) {
      return `Assigned ${added} new desk${added === 1 ? "" : "s"} (of ${desks} manageable). Existing assignments were left in place.`;
    }
    return "All manageable desks assigned to that account where missing.";
  }
  if (notice === "revoked") return "Department assignment revoked.";
  return notice;
}

export default async function AdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; tab?: string[] }>;
  searchParams: Promise<{ error?: string; notice?: string; q?: string; preview?: string; status?: string; department?: string; page?: string; edit?: string; count?: string; total?: string }>;
}) {
  const { locale, tab } = await params;
  const query = await searchParams;
  const active = tab?.[0] || "dashboard";
  if (!adminTabs.includes(active)) notFound();
  const user = await currentUser();
  if (!user) redirect(localePath(locale, "/auth/sign-in?next=/admin"));
  if (!user.roles.some((role) => ["administrator", "editor", "moderator", "journalist"].includes(role))) {
    return <p role="alert" className="rounded-2xl bg-white p-6 dark:bg-white/5">This desk is limited to journalists, editors, moderators and administrators.</p>;
  }
  if (active === "cms" && !user.roles.some((role) => ["administrator", "editor", "journalist"].includes(role))) {
    return <p role="alert" className="rounded-2xl bg-white p-6 dark:bg-white/5">Content management is limited to journalists, editors and administrators.</p>;
  }
  const overview = adminOverviewAggregates();
  const counts = overview.totals;
  const money = overview.money;
  const backup = overview.backup;
  const deskCoverage = coverageBySection();
  const desksUnassigned = deskCoverage.filter((row) => row.editors === 0).length;
  const recentOrders = all<{ id: string; payment_status: string; order_status: string; total_cents: number }>(
    "SELECT id, payment_status, order_status, total_cents FROM marketplace_orders ORDER BY created_at DESC LIMIT 20",
  );
  const paystack = paymentProviderStatus();
  const pendingWork =
    counts.pendingArticles +
    counts.reports +
    counts.unpaidOrders +
    count("SELECT COUNT(*) as count FROM role_requests WHERE status = 'pending'") +
    desksUnassigned;
  return (
    <div className="surface-dashboard desk-overview space-y-7 p-4 md:space-y-8 md:p-6">
      <PageIntro locale={locale} title={t(locale, "admin")} summary={active === "dashboard" ? "Live SQLite aggregates — empty queues stay empty until real work arrives." : active} />
      <Notice error={query.error} notice={humanizeAdminNotice(query.notice, query.count, query.total)} />
      <nav className="desk-overview-nav flex flex-wrap gap-2 text-sm" aria-label="City desks">
        <a className={`rounded-full px-3 py-1 ${active === "dashboard" ? "bg-[#101827] text-[#F5F7FA]" : "bg-white"}`} href={`/${locale}/admin`}>
          Dashboard
        </a>
        {adminDeskLinks.map(([key, label]) => (
          <a key={key} className={`rounded-full px-3 py-1 ${active === key ? "bg-[#101827] text-[#F5F7FA]" : "bg-white"}`} href={`/${locale}/admin/${key}`}>
            {label}
          </a>
        ))}
      </nav>
      {active !== "dashboard" ? (
        <CityAdmin
          locale={locale}
          active={active}
          query={query.q}
          previewId={query.preview}
          status={query.status}
          department={query.department}
          page={query.page ? Number(query.page) : 1}
          editId={query.edit}
        />
      ) : (
        <>
          <section className="glass-card space-y-2 p-4">
            <SectionHeading title="Payments readiness" as="h3" summary="Live charges stay gated until Railway secrets are present. Values below never expose secrets." />
            <div className="flex flex-wrap gap-2">
              <StatusPill tone={paystack.secretKeyConfigured ? "accent" : "warn"}>
                {paystack.secretKeyConfigured ? "PAYSTACK_SECRET_KEY set" : "PAYSTACK_SECRET_KEY missing"}
              </StatusPill>
              <StatusPill tone={paystack.webhookSigningSecretConfigured ? "accent" : "warn"}>
                {paystack.webhookSigningSecretConfigured ? "Webhook secret set" : "PAYSTACK_WEBHOOK_SECRET missing"}
              </StatusPill>
              <StatusPill tone={paystack.enabled ? "brand" : "neutral"}>{paystack.enabled ? "Charges enabled" : "Charges disabled"}</StatusPill>
              <StatusPill tone="champagne">
                {paystack.provider} · {paystack.mode}
              </StatusPill>
            </div>
            <p className="text-sm text-muted">{paystack.reason}</p>
          </section>

          <section className="glass-card space-y-3 p-4">
            <SectionHeading
              title="Money (verified vs pending)"
              as="h3"
              summary="Verified rows come from payments.status = verified only. Pending is not treated as revenue."
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl bg-white/70 px-4 py-3 text-sm dark:bg-white/5">
                <StatusPill tone="accent">Verified</StatusPill>
                <p className="mt-2 font-serif text-2xl text-forest dark:text-cloud">
                  <Money cents={money.verifiedCents} />
                </p>
                <p className="text-muted">{money.verifiedCount} verified payment{money.verifiedCount === 1 ? "" : "s"}</p>
              </div>
              <div className="rounded-2xl bg-white/70 px-4 py-3 text-sm dark:bg-white/5">
                <StatusPill tone={money.pendingCount ? "warn" : "neutral"}>Pending</StatusPill>
                <p className="mt-2 font-serif text-2xl text-forest dark:text-cloud">
                  <Money cents={money.pendingCents} />
                </p>
                <p className="text-muted">{money.pendingCount} pending payment{money.pendingCount === 1 ? "" : "s"} — not counted as paid</p>
              </div>
            </div>
          </section>

          <section className="glass-card space-y-2 p-4">
            <SectionHeading
              title="Backup status"
              as="h3"
              summary="A local copy alone is not off-site. Directory offsite and optional S3/R2 mirror never expose credentials here."
            />
            <div className="flex flex-wrap gap-2">
              <StatusPill tone={backup.latest.ok ? "accent" : "warn"}>{backup.latest.ok ? "Latest backup healthy" : "Backup attention needed"}</StatusPill>
              <StatusPill tone={backup.offsiteDirConfigured ? "brand" : "warn"}>
                {backup.offsiteDirConfigured ? "BACKUP_OFFSITE_DIR set" : "BACKUP_OFFSITE_DIR missing"}
              </StatusPill>
              <StatusPill tone={backup.s3Configured ? "accent" : "neutral"}>
                {backup.s3Configured ? "BACKUP_S3_* configured" : "BACKUP_S3_* optional / unset"}
              </StatusPill>
              {backup.overdue ? <StatusPill tone="warn">Overdue or failed</StatusPill> : null}
            </div>
            <p className="text-sm text-muted">{backup.latest.reason}{typeof backup.latest.ageHours === "number" ? ` · age ${backup.latest.ageHours.toFixed(1)}h` : ""}{backup.latest.bytes ? ` · ${backup.latest.bytes} bytes` : ""}</p>
            {backup.lastFailureReason ? <p className="text-sm text-muted">Last failure: {backup.lastFailureReason}</p> : null}
          </section>

          <section className="glass-card space-y-3 p-4">
            <SectionHeading
              title="Attention"
              as="h3"
              summary="Pending counts only — zero means clear, not missing data."
            />
            <div className="flex flex-wrap gap-2">
              <StatusPill tone={pendingWork ? "warn" : "accent"}>{pendingWork ? `${pendingWork} items need review` : "No pending attention items"}</StatusPill>
              <StatusPill tone={counts.pendingArticles ? "warn" : "neutral"}>{counts.pendingArticles} articles in review</StatusPill>
              <StatusPill tone={counts.reports ? "warn" : "neutral"}>{counts.reports} open reports</StatusPill>
              <StatusPill tone={counts.unpaidOrders ? "warn" : "neutral"}>{counts.unpaidOrders} unpaid orders</StatusPill>
              <StatusPill tone={desksUnassigned ? "warn" : "accent"}>
                {desksUnassigned
                  ? `${desksUnassigned} desk${desksUnassigned === 1 ? "" : "s"} without staff`
                  : "All desks have an editor"}
              </StatusPill>
            </div>
            {desksUnassigned ? (
              <p className="text-sm">
                Prefer one central login over inventing dozens of passwords:{" "}
                <a className="font-semibold text-emerald" href={`/${locale}/admin/departments`}>
                  Departments → Assign all desks
                </a>
                .
              </p>
            ) : null}
          </section>

          <SectionHeading
            title="Platform totals"
            as="h2"
            summary="Users, articles, events, businesses, properties, marketplace, unpaid orders, paid ticket orders, and page views — live SQLite only."
          />
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-5">
            {(
              [
                ["users", counts.users],
                ["articles", counts.articles],
                ["events", counts.events],
                ["businesses", counts.businesses],
                ["properties", counts.properties],
                ["marketplace", counts.marketplace],
                ["unpaidOrders", counts.unpaidOrders],
                ["paidTicketOrders", counts.paidTicketOrders],
                ["pageViews", counts.pageViews],
                ["jobs", counts.jobs],
                ["posts", counts.posts],
                ["pendingArticles", counts.pendingArticles],
                ["reports", counts.reports],
                ["paidMarketplaceOrders", counts.paidMarketplaceOrders],
              ] as const
            ).map(([key, value]) => (
              <div key={key} className="glass-card reveal space-y-2 p-4">
                <StatusPill tone={key.startsWith("pending") || key === "reports" || key === "unpaidOrders" ? (value ? "warn" : "neutral") : "champagne"}>
                  {key}
                </StatusPill>
                <p className="font-serif text-3xl text-forest dark:text-cloud">{value}</p>
              </div>
            ))}
          </div>

          <SectionHeading title="Moderation queues" as="h2" summary="Queues with nothing pending stay hidden. Declining or publishing uses the existing moderate actions." />
          <Queue title="Articles in review" rows={all("SELECT id, slug as title FROM articles WHERE status = 'in_review' LIMIT 20")} kind="article" locale={locale} />
          <Queue title="Businesses" rows={all("SELECT id, name as title FROM businesses WHERE status = 'pending' LIMIT 20")} kind="business" locale={locale} />
          <ClaimQueue locale={locale} />
          <Queue title="Listings" rows={all("SELECT id, title FROM products WHERE listing_status IN ('pending', 'unpublished') LIMIT 20")} kind="product" locale={locale} />
          <Queue title="Published listings" rows={all("SELECT id, title FROM products WHERE listing_status = 'published' LIMIT 20")} kind="product" locale={locale} actions={[{ value: "unpublish", label: "Unpublish" }, { value: "no", label: "Remove" }]} />
          <Queue title="Campaigns" rows={all("SELECT id, title FROM advertising_campaigns WHERE approval_status = 'pending' LIMIT 20")} kind="campaign" locale={locale} />
          <Queue title="Jobs" rows={all("SELECT id, title FROM jobs WHERE status = 'pending' LIMIT 20")} kind="job" locale={locale} />
          <Queue title="Events" rows={all("SELECT id, title FROM events WHERE status = 'pending' LIMIT 20")} kind="event" locale={locale} />
          <Queue title="Role applications" rows={all("SELECT r.id, r.role_name || ' · ' || p.username as title FROM role_requests r JOIN profiles p ON p.user_id = r.user_id WHERE r.status = 'pending' ORDER BY r.created_at LIMIT 20")} kind="role-request" locale={locale} />

          <section className="glass-card space-y-3 p-4">
            <SectionHeading title="Recent marketplace orders" as="h3" summary="An order stays unpaid until a signed payment webhook. This desk cannot mark one paid." />
            {recentOrders.length ? (
              <ul className="space-y-2">
                {recentOrders.map((order) => (
                  <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/70 px-4 py-3 text-sm dark:bg-white/5">
                    <span className="flex flex-wrap gap-2">
                      <StatusPill tone={order.payment_status === "paid" ? "accent" : "warn"}>{order.payment_status}</StatusPill>
                      <StatusPill tone="champagne">{order.order_status}</StatusPill>
                    </span>
                    <Money cents={order.total_cents} />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState locale={locale} title="No marketplace orders yet" hint="Orders appear after buyers checkout. Counts above stay at zero until then." />
            )}
          </section>

          <Queue title="Reports" rows={all("SELECT id, reason as title FROM content_reports WHERE status = 'open' LIMIT 20")} kind="report" locale={locale} />
          <Queue title="Creator posts" rows={all("SELECT id, title FROM creator_posts WHERE status = 'pending' LIMIT 20")} kind="creator" locale={locale} />
          <Queue title="Reward offers" rows={all("SELECT id, title FROM rewards_offers WHERE status = 'pending' LIMIT 20")} kind="reward" locale={locale} />
          <Queue title="Directory submissions" rows={pendingDirectories()} kind="module" locale={locale} />
          <form action={backupAction} className="pt-2">
            <HiddenLocale locale={locale} />
            <button className={button}>{t(locale, "backup")}</button>
          </form>
        </>
      )}
    </div>
  );
}

function count(sql: string): number {
  return get<{ count: number }>(sql)?.count ?? 0;
}

function pendingDirectories(): Array<Record<string, unknown>> {
  return modules.flatMap((spec) =>
    all<Record<string, unknown>>(`SELECT id, ${spec.title} as title FROM ${spec.table} WHERE status = 'pending' AND deleted_at IS NULL LIMIT 8`).map((row) => ({ ...row, module: spec.key })),
  );
}

function ClaimQueue({ locale }: { locale: string }) {
  const rows = listOpenBusinessClaims(20);
  if (!rows.length) return null;
  return (
    <section className="mb-2 glass-card space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-serif text-2xl">Business claims</h2>
        <StatusPill tone="warn">{rows.length} pending</StatusPill>
      </div>
      <p className="text-sm text-muted">Approving transfers ownership and grants the business_owner role. Rejecting requires a reason.</p>
      <ul className="space-y-3">
        {rows.map((row) => (
          <li key={String(row.id)} className="space-y-2 rounded-2xl bg-white/70 px-4 py-3 dark:bg-white/5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold">{String(row.title)}</p>
                <p className="text-sm text-muted">
                  Claimant {String(row.claimant_name)} · {String(row.created_at).slice(0, 19).replace("T", " ")}
                </p>
              </div>
              <StatusPill tone="champagne">{String(row.status)}</StatusPill>
            </div>
            <p className="text-sm whitespace-pre-wrap">{String(row.evidence)}</p>
            {row.contact_phone ? <p className="text-sm">Phone: {String(row.contact_phone)}</p> : null}
            <div className="flex flex-wrap gap-2">
              <form action={moderateAction} className="flex flex-wrap items-end gap-2">
                <HiddenLocale locale={locale} />
                <input type="hidden" name="kind" value="business-claim" />
                <input type="hidden" name="id" value={String(row.id)} />
                <input type="hidden" name="approve" value="yes" />
                <Field label="Note (optional)">
                  <input name="note" className={control} placeholder="Approval note" />
                </Field>
                <button className={button}>Approve claim</button>
              </form>
              <form action={moderateAction} className="flex flex-wrap items-end gap-2">
                <HiddenLocale locale={locale} />
                <input type="hidden" name="kind" value="business-claim" />
                <input type="hidden" name="id" value={String(row.id)} />
                <input type="hidden" name="approve" value="no" />
                <Field label="Rejection reason">
                  <input name="note" required className={control} placeholder="Why this claim was declined" />
                </Field>
                <button className={button}>Reject claim</button>
              </form>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Queue({ title, rows, kind, locale, actions }: { title: string; rows: Array<Record<string, unknown>>; kind: string; locale: string; actions?: Array<{ value: string; label: string }> }) {
  if (!rows.length) return null;
  const action = kind === "article" ? reviewNewsAction : moderateAction;
  const choices = actions || (kind === "article" ? [{ value: "publish", label: t(locale, "publish") }] : [{ value: "yes", label: t(locale, "publish") }, { value: "no", label: "Decline" }]);
  return (
    <section className="mb-2 glass-card space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-serif text-2xl">{title}</h2>
        <StatusPill tone="warn">{rows.length} pending</StatusPill>
      </div>
      <ul className="space-y-2">
        {rows.map((row) => (
          <li key={String(row.id)} className="flex items-center justify-between gap-3 rounded-2xl bg-white/70 px-4 py-3 dark:bg-white/5">
            <span>{String(row.title)}</span>
            <div className="flex gap-2">
              {choices.map((choice) => (
                <form key={choice.value} action={action}>
                  <HiddenLocale locale={locale} />
                  <input type="hidden" name="id" value={String(row.id)} />
                  <input type="hidden" name="kind" value={kind} />
                  {row.module ? <input type="hidden" name="module" value={String(row.module)} /> : null}
                  <input type="hidden" name={kind === "article" ? "decision" : "approve"} value={choice.value} />
                  <button className={button}>{choice.label}</button>
                </form>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
