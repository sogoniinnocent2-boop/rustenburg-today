import { HiddenLocale, button } from "@/components/chrome";
import { paystackCheckoutAction } from "@/server/actions";
import { paymentProviderStatus, type PaymentReferenceType } from "@/server/payments";

export function PaymentGateNotice({ className = "" }: { className?: string }) {
  const status = paymentProviderStatus();
  if (status.enabled) {
    return (
      <p className={`text-sm text-muted ${className}`.trim()} role="status">
        Paystack checkout is available in {status.mode} mode. Orders stay unpaid until Paystack verifies the charge —
        this site never invents a paid status.
      </p>
    );
  }

  const missing: string[] = [];
  if (status.provider !== "paystack") missing.push("PAYMENT_PROVIDER=paystack");
  if (status.provider === "paystack" || status.provider === "none" || !status.provider) {
    if (!status.secretKeyConfigured) missing.push("PAYSTACK_SECRET_KEY");
    if (!status.publicKeyConfigured) missing.push("PAYSTACK_PUBLIC_KEY (or NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY)");
    if (status.mode !== "sandbox" && status.mode !== "live") {
      missing.push("PAYMENT_MODE=sandbox|live (or admin desk payment_mode)");
    }
    if (!status.webhookSigningSecretConfigured) {
      missing.push("PAYSTACK_WEBHOOK_SECRET (whsec_… — required for modern Paystack-Signature webhooks)");
    }
  }

  return (
    <aside className={`glass-card space-y-2 p-4 text-sm ${className}`.trim()} role="status">
      <p className="font-semibold text-forest dark:text-cloud">Card checkout is gated</p>
      <p>{status.reason}</p>
      <p className="text-muted">
        Nothing on this page can mark an order, ticket, campaign or subscription as paid. Configure the owner
        secrets below, then re-check provider status.
      </p>
      {missing.length ? (
        <ul className="list-disc space-y-1 pl-5 font-mono text-xs">
          {missing.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : null}
      <p className="text-xs text-muted">
        Also required for OAuth sign-in (separate from payments): GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET,
        APPLE_CLIENT_ID / APPLE_TEAM_ID / APPLE_KEY_ID / APPLE_PRIVATE_KEY, FACEBOOK_APP_ID / FACEBOOK_APP_SECRET.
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
        Checkout gated: {status.reason}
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
