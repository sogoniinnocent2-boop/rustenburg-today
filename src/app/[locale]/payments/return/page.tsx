import Link from "next/link";
import { localePath } from "@/lib/i18n";
import { Notice, PageIntro, button } from "@/components/chrome";
import { confirmPaystackReturn } from "@/server/finance";

export const metadata = { robots: { index: false, follow: false } };

export default async function PaymentReturnPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ reference?: string; trxref?: string; error?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const reference = query.reference || query.trxref;
  const verification = await confirmPaystackReturn(reference);

  return (
    <div className="space-y-6">
      <PageIntro
        locale={locale}
        title="Payment return"
        summary="You left the payment provider. Payment is only confirmed after provider verification — this page never marks an order paid on its own."
      />
      <Notice error={query.error} />
      <section className="glass-card space-y-3 p-4 text-sm" role="status">
        {reference ? <p className="font-mono">Reference: {reference}</p> : null}
        <p>{verification.message}</p>
        {verification.status ? <p>Verify result: {verification.status}</p> : null}
        <p className="text-muted">markedPaidByReturnPage: {String(verification.markedPaidByReturnPage)}</p>
      </section>
      <div className="flex flex-wrap gap-3 text-sm">
        <Link className={button} href={localePath(locale, "/account/orders")}>
          Orders
        </Link>
        <Link className={button} href={localePath(locale, "/tickets")}>
          Tickets
        </Link>
        <Link className={button} href={localePath(locale, "/plans")}>
          Plans
        </Link>
      </div>
    </div>
  );
}
