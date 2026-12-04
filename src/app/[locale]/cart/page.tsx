import Link from "next/link";
import { redirect } from "next/navigation";
import { localePath, t } from "@/lib/i18n";
import { HiddenLocale, Money, Notice, PageIntro, button, control } from "@/components/chrome";
import { EmptyState } from "@/components/ui/EmptyState";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { StatusPill } from "@/components/ui/StatusPill";
import { PaymentGateNotice } from "@/components/paystack-pay";
import { cartAction } from "@/server/actions";
import { listCart } from "@/server/commerce";
import { platformFeeSummary } from "@/server/payments";
import { currentUser } from "@/server/session";
import { logPageView } from "@/server/store";

export default async function CartPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const user = await currentUser();
  if (!user) redirect(localePath(locale, "/auth/sign-in?next=/cart"));
  logPageView("/cart", user.id);
  const items = listCart(user.id);
  const totalCents = items.reduce((sum, item) => sum + Number(item.price_cents || 0) * Number(item.quantity || 0), 0);
  const fees = platformFeeSummary();

  return (
    <div className="surface-commerce space-y-6 p-3 md:p-5">
      <PageIntro locale={locale} kicker={t(locale, "nav.marketplace")} title="Cart" summary="Items you added stay here until you check out. Checkout creates unpaid marketplace order records; they are paid only after the payment provider confirms." />
      <Notice error={query.error} notice={query.notice} />
      <div className="flex flex-wrap gap-2">
        <StatusPill tone={items.length ? "brand" : "neutral"}>
          {items.length ? `${items.length} line${items.length === 1 ? "" : "s"}` : "Empty"}
        </StatusPill>
        {query.error ? <StatusPill tone="warn">Checkout blocked</StatusPill> : null}
        {query.notice ? <StatusPill tone="accent">Updated</StatusPill> : null}
      </div>
      <PaymentGateNotice />
      <p className="text-sm text-muted">
        Listed prices are seller totals. Platform commission after verified payment: {fees.marketplaceCommissionPercent}% ({fees.marketplaceCommissionBps} bps).
      </p>
      {items.length ? (
        <>
          <SectionHeading title="Cart lines" as="h2" summary="Update quantities or remove a line before checkout. Nothing here is charged yet." />
          <ul className="space-y-3">
            {items.map((item) => (
              <li key={String(item.id)} className="glass-card flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                <div>
                  <Link className="font-semibold" href={localePath(locale, `/marketplace/${String(item.slug)}`)}>
                    {String(item.title)}
                  </Link>
                  <p>
                    <Money cents={Number(item.price_cents)} /> · qty {Number(item.quantity)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <form action={cartAction} className="flex items-center gap-2">
                    <HiddenLocale locale={locale} />
                    <input type="hidden" name="intent" value="update" />
                    <input type="hidden" name="product" value={String(item.product_id)} />
                    <input type="hidden" name="return" value="/cart" />
                    <input name="quantity" type="number" min={0} max={20} defaultValue={Number(item.quantity)} className={`${control} w-20`} />
                    <button className={button}>Update</button>
                  </form>
                  <form action={cartAction}>
                    <HiddenLocale locale={locale} />
                    <input type="hidden" name="intent" value="remove" />
                    <input type="hidden" name="product" value={String(item.product_id)} />
                    <input type="hidden" name="return" value="/cart" />
                    <button className={button}>Remove</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <EmptyState
          locale={locale}
          title="Your cart is empty"
          hint={
            query.error
              ? `Checkout could not finish: ${query.error}. Add a listing and try again — this page never invents a paid order.`
              : "Browse the marketplace and add a listing. Checkout still creates an unpaid order until Paystack verifies payment."
          }
          createHref="/marketplace"
          createLabel="Browse marketplace"
        />
      )}
      {items.length ? (
        <>
          <SectionHeading title="Checkout" as="h2" summary="Creates unpaid marketplace order rows only. Pay later from Account → Orders when Paystack is configured." />
          <p className="text-sm">
            Subtotal: <Money cents={totalCents} />
          </p>
          <form action={cartAction} className="glass-card max-w-md space-y-3 p-4">
            <HiddenLocale locale={locale} />
            <input type="hidden" name="intent" value="checkout" />
            <input type="hidden" name="return" value="/cart" />
            <label className="block text-sm">
              Fulfilment
              <select name="fulfilment" className={`${control} mt-1`}>
                <option value="collection">Collection</option>
                <option value="delivery">Delivery</option>
              </select>
            </label>
            <label className="block text-sm">
              Notes
              <textarea name="notes" className={`${control} mt-1`} rows={2} />
            </label>
            <button className={button}>Check out (creates unpaid order)</button>
            <p className="text-xs text-muted">After checkout you can pay from Account → Orders only when Paystack secrets are configured. This button never marks paid.</p>
          </form>
        </>
      ) : null}
      <p className="text-sm">
        <Link className="font-semibold" href={localePath(locale, "/marketplace")}>
          Back to marketplace
        </Link>
        {" · "}
        <Link className="font-semibold" href={localePath(locale, "/account/orders")}>
          Orders
        </Link>
      </p>
    </div>
  );
}
