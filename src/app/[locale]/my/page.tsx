import Link from "next/link";
import { redirect } from "next/navigation";
import { localePath, t } from "@/lib/i18n";
import { Money, Notice, PageIntro, button } from "@/components/chrome";
import { EmptyState } from "@/components/ui/EmptyState";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { StatusPill } from "@/components/ui/StatusPill";
import { listCart } from "@/server/commerce";
import { listApplications } from "@/server/city";
import { listMyPayoutObligations } from "@/server/payments";
import { listJobAlerts, listMyViewingRequests } from "@/server/platform";
import { currentUser } from "@/server/session";
import { listMySubmissions } from "@/server/submissions";
import { logPageView } from "@/server/store";
import { all, get } from "@/server/db";

export const metadata = { robots: { index: false, follow: false } };

export default async function MyRustenburgPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const user = await currentUser();
  if (!user) redirect(localePath(locale, "/auth/sign-in?next=/my"));
  logPageView("/my", user.id);

  const payouts = listMyPayoutObligations(user.id, 8);
  const owedNet = payouts.filter((row) => row.status === "owed").reduce((sum, row) => sum + row.net_cents, 0);
  const cartLines = listCart(user.id).length;
  const unpaidOrders = Number(
    get<{ count: number }>(
      "SELECT COUNT(*) as count FROM marketplace_orders WHERE buyer_id = ? AND payment_status = 'unpaid'",
      user.id,
    )?.count ?? 0,
  );
  const ticketCount = Number(
    get<{ count: number }>(
      "SELECT COUNT(*) as count FROM issued_tickets WHERE user_id = ? AND status IN ('issued','refund_requested','checked_in')",
      user.id,
    )?.count ?? 0,
  );
  const savedCount = Number(
    get<{ count: number }>("SELECT COUNT(*) as count FROM bookmarks WHERE user_id = ?", user.id)?.count ?? 0,
  );
  const applications = listApplications(user.id).length;
  const jobAlerts = listJobAlerts(user.id).filter((row) => row.enabled).length;
  const myViewings = listMyViewingRequests(user.id, 5);
  const mySubmissions = listMySubmissions(user.id);
  const submissionCount = mySubmissions.length;
  const pendingSubmissions = mySubmissions.filter((row) =>
    ["SUBMITTED", "UNDER_REVIEW", "NEEDS_CHANGES"].includes(row.lifecycle),
  ).length;
  const ownedBusinesses = Number(
    get<{ c: number }>("SELECT COUNT(*) as c FROM businesses WHERE owner_id = ? AND deleted_at IS NULL", user.id)?.c ?? 0,
  );
  const recentOrders = all<{ id: string; payment_status: string; order_status: string; total_cents: number; created_at: string }>(
    "SELECT id, payment_status, order_status, total_cents, created_at FROM marketplace_orders WHERE buyer_id = ? ORDER BY created_at DESC LIMIT 5",
    user.id,
  );

  const links: Array<{ href: string; label: string; hint: string }> = [
    { href: "/account/profile", label: "Profile", hint: "Name, photo and visibility" },
    { href: "/submit", label: "Submission centre", hint: "Send news, events, businesses and listings for review" },
    { href: "/my/submissions", label: "My submissions", hint: "Track review status for everything you submitted" },
    { href: "/saved", label: t(locale, "saved"), hint: "Items you bookmarked" },
    { href: "/account/notifications", label: "Notifications", hint: "Alerts and official news" },
    { href: "/education", label: "Learning & study", hint: "Schools, challenges and games" },
    { href: "/learners-licence", label: "Elite Learner's Licence Practice", hint: "Practice track" },
    { href: "/tickets", label: t(locale, "nav.tickets"), hint: "Your event tickets" },
    { href: "/cart", label: "Cart", hint: "Marketplace basket before checkout" },
    { href: "/account/orders", label: "Orders", hint: "Marketplace orders" },
    { href: "/account/billing", label: "Billing", hint: "Payments and seller/organiser statements" },
    { href: "/account/applications", label: "Applications", hint: "Jobs you applied for" },
    { href: "/account/alerts", label: "Job alerts", hint: "Keyword watches for vacancies" },
    { href: "/plans?audience=business", label: "Business plans", hint: "Quotes and featured deals" },
    { href: "/plans?audience=personal", label: "Personal plans", hint: "Community and family packages" },
    { href: "/safetrack", label: t(locale, "nav.safetrack"), hint: "Household safety tools" },
    { href: "/plans", label: "Subscriptions & plans", hint: "All audiences" },
  ];

  const stats: Array<{ label: string; value: number; tone: "neutral" | "brand" | "accent" | "warn" }> = [
    { label: "Cart lines", value: cartLines, tone: cartLines ? "accent" : "neutral" },
    { label: "Unpaid orders", value: unpaidOrders, tone: unpaidOrders ? "warn" : "neutral" },
    { label: "Tickets", value: ticketCount, tone: ticketCount ? "brand" : "neutral" },
    { label: "Saved", value: savedCount, tone: savedCount ? "accent" : "neutral" },
    { label: "Applications", value: applications, tone: "neutral" },
    { label: "Job alerts", value: jobAlerts, tone: "neutral" },
  ];

  return (
    <div className="surface-dashboard space-y-6 p-4 md:p-6">
      <PageIntro
        locale={locale}
        kicker={t(locale, "hub.mine")}
        title={t(locale, "hub.mine")}
        summary={`Signed in as ${user.displayName}. Open only the tools on your account — this page does not replace the public homepage.`}
      />
      <Notice error={query.error} notice={query.notice} />

      <section className="glass-card space-y-3 p-4 md:p-5" aria-label="Contribute">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald">Contribute</p>
        <p className="text-sm text-muted">Send stories, events and listings for review — statuses update on My submissions.</p>
        <div className="flex flex-wrap gap-2">
          <Link className="rounded-full bg-emerald px-4 py-2 text-sm font-semibold text-white" href={localePath(locale, "/submit")}>
            Submission centre
          </Link>
          <Link className="inline-flex items-center gap-2 rounded-full border border-black/10 px-4 py-2 text-sm font-semibold dark:border-white/15" href={localePath(locale, "/my/submissions")}>
            <span>My submissions</span>
            {submissionCount ? <StatusPill tone={pendingSubmissions ? "champagne" : "neutral"}>{submissionCount}</StatusPill> : null}
          </Link>
          <Link className="inline-flex items-center gap-2 rounded-full border border-black/10 px-4 py-2 text-sm font-semibold dark:border-white/15" href={localePath(locale, "/account/listings")}>
            <span>Listings</span>
            {ownedBusinesses ? <StatusPill tone="brand">{ownedBusinesses}</StatusPill> : null}
          </Link>
          <Link className="rounded-full border border-black/10 px-4 py-2 text-sm font-semibold dark:border-white/15" href={localePath(locale, "/business/new")}>
            Register a business
          </Link>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6" aria-label="Account summary">
        {stats.map((item) => (
          <div key={item.label} className="glass-card reveal space-y-2 p-4">
            <StatusPill tone={item.tone}>{item.label}</StatusPill>
            <p className="font-serif text-3xl text-forest dark:text-cloud">{item.value}</p>
          </div>
        ))}
      </section>

      {myViewings.length ? (
        <section className="glass-card space-y-3 p-4">
          <SectionHeading title="Your viewing requests" as="h2" />
          <ul className="space-y-2 text-sm">
            {myViewings.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{row.property_title}</span>
                <StatusPill tone="champagne">{row.status}</StatusPill>
                <span className="text-muted">{row.requested_for}</span>
              </li>
            ))}
          </ul>
          <Link className="font-semibold text-emerald" href={localePath(locale, "/property")}>
            Browse property
          </Link>
        </section>
      ) : null}

      <section className="glass-card space-y-3 p-4">
        <SectionHeading title="Recent marketplace orders" as="h2" summary="Paid status only changes after verified payment confirmation." />
        {recentOrders.length ? (
          <ul className="space-y-2 text-sm">
            {recentOrders.map((order) => (
              <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/60 px-3 py-2 dark:bg-white/5">
                <span>
                  <StatusPill tone={order.payment_status === "paid" ? "accent" : "warn"}>{order.payment_status}</StatusPill>
                  <span className="ml-2">{order.order_status}</span>
                </span>
                <Money cents={order.total_cents} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState locale={locale} title="No marketplace orders yet" hint="When you checkout, orders appear here with verified payment status." createHref="/marketplace" createLabel="Browse marketplace" />
        )}
        <Link className="text-sm font-semibold text-emerald" href={localePath(locale, "/account/orders")}>
          All orders
        </Link>
      </section>

      {payouts.length ? (
        <section className="glass-card space-y-2 p-4">
          <SectionHeading title="Seller / organiser payouts" as="h2" />
          <p className="text-sm text-muted">
            Owed net scheduled for offline bank transfer: <Money cents={owedNet} />. Automatic provider payouts are not enabled yet — full lines are under Billing.
          </p>
          <ul className="space-y-1 text-sm">
            {payouts.slice(0, 5).map((row) => (
              <li key={row.id}>
                {row.reference_type} · {row.status === "owed" ? "owed / scheduled offline" : row.status} · net <Money cents={row.net_cents} />
              </li>
            ))}
          </ul>
          <p className="text-sm">
            <Link className="font-semibold" href={localePath(locale, "/account/billing")}>
              Billing
            </Link>
            {" · "}
            <Link className="font-semibold" href={localePath(locale, "/account/seller")}>
              Full seller / organiser statement + bank details
            </Link>
          </p>
        </section>
      ) : null}

      <SectionHeading title="Your tools" as="h2" summary="Shortcuts into account areas that already exist on the platform." />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {links.map((item) => (
          <Link key={item.href} href={localePath(locale, item.href)} className="glass-card lift block space-y-1 p-4 transition hover:bg-white/70 dark:hover:bg-white/10">
            <p className="font-semibold text-forest dark:text-cloud">{item.label}</p>
            <p className="text-sm text-muted">{item.hint}</p>
          </Link>
        ))}
      </div>
      <p className="text-sm">
        <Link className={button} href={localePath(locale, "/account")}>
          Account overview
        </Link>
      </p>
    </div>
  );
}
