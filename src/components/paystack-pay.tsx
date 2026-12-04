import { HiddenLocale, button } from "@/components/chrome";
import { paystackCheckoutAction } from "@/server/actions";
import { paymentProviderStatus, type PaymentReferenceType } from "@/server/payments";

export function PaystackPayForm({
  locale,
  referenceType,
  referenceId,
  returnPath,
  label = "Pay with Paystack",
}: {
  locale: string;
  referenceType: PaymentReferenceType;
  referenceId: string;
  returnPath?: string;
  label?: string;
}) {
  const status = paymentProviderStatus();
  if (!status.enabled) {
    return (
      <p className="text-sm text-muted" role="status">
        Checkout unavailable: {status.reason}
      </p>
    );
  }
  return (
    <form action={paystackCheckoutAction} className="inline">
      <HiddenLocale locale={locale} />
      <input type="hidden" name="reference_type" value={referenceType} />
      <input type="hidden" name="reference_id" value={referenceId} />
      {returnPath ? <input type="hidden" name="return" value={returnPath} /> : null}
      <button className={button} type="submit">
        {label}
      </button>
    </form>
  );
}
