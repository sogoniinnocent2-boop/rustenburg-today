import Link from "next/link";
import { localePath } from "@/lib/i18n";
import { HiddenLocale, Money, Notice, button, control } from "@/components/chrome";
import { PaymentGateNotice, PaystackPayForm } from "@/components/paystack-pay";
import { planAction } from "@/server/actions";
import { activePlan, listPlans, resolveSubscriptionAmount, revenueLines, type PlanAudience } from "@/server/commercial";
import { all } from "@/server/db";
import { hasPermission } from "@/server/permissions";
import { effectivePaymentMode, listUserPayments } from "@/server/payments";
import { currentUser } from "@/server/session";
import { logPageView } from "@/server/store";

const TABS: Array<{ id: PlanAudience; label: string }> = [
  { id: "personal", label: "Personal" },
  { id: "business", label: "Business" },
  { id: "school", label: "School" },
];

export default async function PlansPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string; audience?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const audience: PlanAudience =
    query.audience === "personal" || query.audience === "school" || query.audience === "business" ? query.audience : "personal";
  const user = await currentUser();
  logPageView("/plans", user?.id ?? null);
  const plans = listPlans(audience);
  const current = user ? activePlan(user.id) : null;
  const history = user
    ? all<{ id: string; name: string; status: string; amount_cents: number; period_end: string | null }>(
        "SELECT s.id, p.name, s.status, s.amount_cents, s.period_end FROM business_subscriptions s JOIN commercial_plans p ON p.code = s.plan_code WHERE s.user_id = ? ORDER BY s.created_at DESC",
        user.id,
      )
    : [];
  const admin = user ? hasPermission(user.id, "admin.access") : false;
  const revenue = admin ? revenueLines() : [];
  const paymentHistory = user ? listUserPayments(user.id).slice(0, 8) : [];
  const paymentMode = effectivePaymentMode();
  const paymentCopy =
    paymentMode === "disabled"
      ? "Payments are not connected, so a priced plan opens as a preview. A preview is not a payment and it is not revenue."
      : "A priced plan stays unpaid until a signed payment confirmation from the payment provider.";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-4xl">Plans</h1>
        <p className="mt-2 max-w-2xl text-sm">
          Free community access stays free: news, jobs, notices, core lessons, Elite Learner&apos;s Licence Practice, games and competition entry.
          Choose Personal, Business or School. Payment mode: {paymentMode}. {paymentCopy}
        </p>
      </div>
      <Notice error={query.error} notice={query.notice} />
      <PaymentGateNotice />
      <div className="flex flex-wrap gap-2">
        {TABS.map((tab) => (
          <Link
            key={tab.id}
            href={localePath(locale, `/plans?audience=${tab.id}`)}
            className={tab.id === audience ? `${button}` : "rounded-full border px-3 py-2 text-sm"}
            aria-current={tab.id === audience ? "page" : undefined}
          >
            {tab.label}
          </Link>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {plans.map((plan) => {
          const closed = (plan.code === "enterprise" || plan.code === "school_network") && plan.price_cents === 0;
          const annualCents = resolveSubscriptionAmount(plan, "annual");
          return (
            <article key={plan.code} className="glass-card space-y-3 p-4">
              <h2 className="font-serif text-2xl">{plan.name}</h2>
              <p>
                <Money cents={plan.price_cents} />
                {plan.price_cents ? " / month" : ""}
              </p>
              {plan.price_cents ? (
                <p className="text-sm text-muted">
                  Annual: <Money cents={annualCents} />
                  {plan.annual_price_cents == null ? " (monthly × 10)" : ""}
                </p>
              ) : null}
              <p className="text-sm">{plan.summary}</p>
              {user ? (
                <form action={planAction} className="space-y-2">
                  <HiddenLocale locale={locale} />
                  <input type="hidden" name="plan" value={plan.code} />
                  {plan.price_cents ? (
                    <select name="interval" className={control} defaultValue="monthly">
                      <option value="monthly">Monthly</option>
                      <option value="annual">Annual</option>
                    </select>
                  ) : (
                    <input type="hidden" name="interval" value="monthly" />
                  )}
                  <button className={button} disabled={closed && current?.code !== plan.code}>
                    {current?.code === plan.code
                      ? "Current plan"
                      : closed
                        ? "Checkout closed"
                        : plan.price_cents
                          ? paymentMode === "disabled"
                            ? "Use as a preview"
                            : "Request this plan"
                          : "Use free plan"}
                  </button>
                </form>
              ) : (
                <Link className="text-sm font-semibold" href={localePath(locale, "/auth/sign-in")}>
                  Sign in to choose a plan
                </Link>
              )}
            </article>
          );
        })}
      </div>
      {user ? (
        <section className="space-y-3">
          <h2 className="font-serif text-2xl">Your plans</h2>
          {history.length ? (
            history.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <p>
                  {item.name} · {item.status} · <Money cents={item.amount_cents} />
                  {item.period_end ? ` · period ends ${item.period_end.slice(0, 10)}` : ""}
                </p>
                {item.status === "unpaid" ? <PaystackPayForm locale={locale} referenceType="subscription" referenceId={item.id} returnPath="/plans" /> : null}
              </div>
            ))
          ) : (
            <p className="text-sm">No plan is on your account.</p>
          )}
          <form action={planAction}>
            <HiddenLocale locale={locale} />
            <input type="hidden" name="intent" value="cancel" />
            <button className={button}>Cancel current plan</button>
          </form>
          <div className="space-y-2">
            <h3 className="font-semibold">Payment history</h3>
            <p className="text-sm text-muted">
              Records from the payments table only.{" "}
              <Link className="font-semibold" href={localePath(locale, "/account/billing")}>
                Full billing
              </Link>
            </p>
            {paymentHistory.length ? (
              paymentHistory.map((row) => (
                <p key={row.id} className="text-sm">
                  {row.reference_type} · {row.status} · <Money cents={row.amount_cents} />
                </p>
              ))
            ) : (
              <p className="text-sm">No payment records yet.</p>
            )}
          </div>
          {current && (current.rank >= 2 || (current.entitlements_json || "").includes("feature_deal")) ? (
            <form action={planAction} className="flex flex-wrap gap-2">
              <HiddenLocale locale={locale} />
              <input type="hidden" name="intent" value="feature" />
              <input name="deal" required placeholder="Your deal id" className={control} />
              <button className={button}>Feature my deal</button>
            </form>
          ) : null}
        </section>
      ) : null}
      {admin ? (
        <section className="space-y-3">
          <h2 className="font-serif text-2xl">Verified payments</h2>
          {revenue.length ? (
            revenue.map((line) => (
              <p key={line.reference_type} className="text-sm">
                {line.reference_type}: {line.payments} verified · <Money cents={line.cents} />
              </p>
            ))
          ) : (
            <p className="text-sm">No verified payment is on file. This is not a revenue forecast.</p>
          )}
          <h3 className="font-serif text-xl">Package management</h3>
          <form action={planAction} className="grid max-w-md gap-2">
            <HiddenLocale locale={locale} />
            <input type="hidden" name="intent" value="price" />
            <select name="plan" className={control}>
              {listPlans("all").map((plan) => (
                <option key={plan.code} value={plan.code}>
                  {plan.name} ({plan.audience})
                </option>
              ))}
            </select>
            <input name="cents" required placeholder="New price in cents" className={control} />
            <button className={button}>Update listed price</button>
          </form>
          <form action={planAction} className="grid max-w-md gap-2">
            <HiddenLocale locale={locale} />
            <input type="hidden" name="intent" value="upsert" />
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
          <form action={planAction} className="grid max-w-md gap-2">
            <HiddenLocale locale={locale} />
            <input type="hidden" name="intent" value="entitlements" />
            <select name="plan" className={control}>
              {listPlans("all").map((plan) => (
                <option key={`ent-${plan.code}`} value={plan.code}>
                  {plan.name} ({plan.audience})
                </option>
              ))}
            </select>
            <textarea name="entitlements" required className={control} rows={3} placeholder='{"feature_property":true}' />
            <button className={button}>Replace plan entitlements</button>
          </form>
        </section>
      ) : null}
      <p className="text-sm">
        <Link href={localePath(locale, "/network")}>Request a quote</Link> stays free for the customer.
      </p>
    </div>
  );
}
