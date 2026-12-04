import { HiddenLocale, button } from "@/components/chrome";
import { paystackCheckoutAction } from "@/server/actions";
import { paymentProviderStatus, type PaymentReferenceType } from "@/server/payments";

/**
 * Public-facing payment honesty notice.
 * Never lists secret env names or OAuth credentials on visitor pages.
 * Pass `detail="ops"` only on admin/ops surfaces that already require staff roles.
 */
export function PaymentGateNotice({
  className = "",
  detail = "public",
}: {
  className?: string;
  detail?: "public" | "ops";
}) {
  const status = paymentProviderStatus();
  if (status.enabled) {
    return (
      <p className={`payment-gate is-ready text-sm text-muted ${className}`.trim()} role="status">
        Card checkout is available in {status.mode} mode. Orders stay unpaid until Paystack verifies the charge —
        this site never invents a paid status.
      </p>
    );
  }

  if (detail === "ops") {
    const missing: string[] = [];
    if (status.provider !== "paystack") missing.push("PAYMENT_PROVIDER=paystack");
    if (!status.secretKeyConfigured) missing.push("PAYSTACK_SECRET_KEY");
    if (!status.publicKeyConfigured) missing.push("PAYSTACK_PUBLIC_KEY (or NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY)");
    if (status.mode !== "sandbox" && status.mode !== "live") {
      missing.push("PAYMENT_MODE=sandbox|live (or admin desk payment_mode)");
    }
    if (!status.webhookSigningSecretConfigured) {
      missing.push("PAYSTACK_WEBHOOK_SECRET");
    }
    return (
      <aside className={`payment-gate is-ops glass-card space-y-2 p-4 text-sm ${className}`.trim()} role="status">
        <p className="font-semibold text-forest dark:text-cloud">Card checkout is gated</p>
        <p>{status.reason}</p>
        <p className="text-muted">
          Nothing here can mark an order paid. Set Railway secrets from OWNER_LAUNCH_HANDOVER.md, then re-check provider status.
        </p>
        {missing.length ? (
          <ul className="list-disc space-y-1 pl-5 font-mono text-xs">
            {missing.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        ) : null}
      </aside>
    );
  }

  return (
    <aside className={`payment-gate is-public empty-editorial ${className}`.trim()} role="status">
      <div className="empty-editorial-accent" aria-hidden="true" />
      <p className="empty-editorial-kicker">Payments</p>
      <p className="empty-editorial-title">Card checkout is temporarily unavailable</p>
      <p className="empty-editorial-hint">
        You can still browse, save items and create unpaid reservations. Nothing is charged until card payments are enabled
        and verified by the payment provider.
      </p>
    </aside>
  );
}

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
        Checkout is unavailable until card payments are enabled. {status.reason}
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
