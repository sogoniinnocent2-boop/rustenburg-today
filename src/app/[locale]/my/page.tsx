import Link from "next/link";
import { redirect } from "next/navigation";
import { localePath, t } from "@/lib/i18n";
import { Money, Notice, PageIntro, button } from "@/components/chrome";
import { listCart } from "@/server/commerce";
import { listApplications } from "@/server/city";
import { listMyPayoutObligations } from "@/server/payments";
import { listJobAlerts, listMyViewingRequests } from "@/server/platform";
import { currentUser } from "@/server/session";
import { logPageView } from "@/server/store";
import { get } from "@/server/db";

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
  const applications = listApplications(user.id).length;
  const jobAlerts = listJobAlerts(user.id).filter((row) => row.enabled).length;
  const myViewings = listMyViewingRequests(user.id, 5);

  const links: Array<{ href: string; label: string; hint: string }> = [
    { href: "/account/profile", label: "Profile", hint: "Name, photo and visibility" },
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

  return (
    <div className="space-y-6">
      <PageIntro
        locale={locale}
        kicker={t(locale, "hub.mine")}
        title={t(locale, "hub.mine")}
        summary={`Signed in as ${user.displayName}. Open only the tools on your account — this page does not replace the public homepage.`}
      />
      <Notice error={query.error} notice={query.notice} />
      <section className="glass-card grid gap-3 p-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <p>
          Cart lines: <strong>{cartLines}</strong>
        </p>
        <p>
          Unpaid orders: <strong>{unpaidOrders}</strong>
        </p>
        <p>
          Job applications: <strong>{applications}</strong>
        </p>
        <p>
          Active job alerts: <strong>{jobAlerts}</strong>
        </p>
      </section>
      {myViewings.length ? (
        <section className="glass-card space-y-2 p-4">
          <h2 className="font-serif text-2xl">Your viewing requests</h2>
          <ul className="space-y-1 text-sm">
            {myViewings.map((row) => (
              <li key={row.id}>
                {row.property_title} · {row.status} · {row.requested_for}
              </li>
            ))}
          </ul>
          <Link className="font-semibold" href={localePath(locale, "/property")}>
            Browse property
          </Link>
        </section>
      ) : null}
      {payouts.length ? (
        <section className="glass-card space-y-2 p-4">
          <h2 className="font-serif text-2xl">Seller / organiser payouts</h2>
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
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {links.map((item) => (
          <Link key={item.href} href={localePath(locale, item.href)} className="glass-card block space-y-1 p-4 transition hover:bg-white/70">
            <p className="font-semibold text-forest">{item.label}</p>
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
