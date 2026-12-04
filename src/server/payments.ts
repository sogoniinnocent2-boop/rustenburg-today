import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { all, get, newId, run, transaction } from "./db";
import { AppError } from "./errors";
import { ensureReady } from "./init";
import { hasPermission, requirePermission } from "./permissions";
import { audit, setting } from "./store";
import { assertActive, type SessionUser } from "./auth";
import { issueTicketCodes } from "./platform";

export type PaymentReferenceType = "order" | "course" | "campaign" | "ticket" | "subscription";

const payloadSchema = z.object({
  event_id: z.string().min(4).max(120),
  type: z.literal("payment.succeeded"),
  reference_type: z.enum(["order", "course", "campaign", "ticket", "subscription"]),
  reference_id: z.string().uuid(),
  amount_cents: z.number().int().positive(),
  currency: z.literal("ZAR"),
});

const referenceTypeSchema = z.enum(["order", "course", "campaign", "ticket", "subscription"]);

function signaturesMatch(secret: string, body: string, signature: string): boolean {
  const expected = createHmac("sha256", secret).update(body).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

const PAYSTACK_SIGNATURE_TOLERANCE_SECONDS = 300;

function paystackSignaturesMatch(secret: string, body: string | Buffer, signature: string): boolean {
  const expected = createHmac("sha512", secret).update(body).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

function paystackSecret(): string | undefined {
  const value = process.env.PAYSTACK_SECRET_KEY?.trim();
  return value || undefined;
}

function paystackPublicKey(): string | undefined {
  const value = process.env.PAYSTACK_PUBLIC_KEY?.trim() || process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY?.trim();
  return value || undefined;
}

/** Dashboard webhook signing secret (`whsec_…`). Not the secret key. */
function paystackWebhookSigningSecret(): string | undefined {
  const value = process.env.PAYSTACK_WEBHOOK_SECRET?.trim();
  return value || undefined;
}

/**
 * Verify Paystack-Signature (whsec_) with ±300s replay window, or fall back to
 * X-Paystack-Signature (HMAC-SHA512 of raw body with secret key) when the modern
 * header is absent. If Paystack-Signature is present but invalid, do not fall back.
 */
export function verifyPaystackRequestSignatures(input: {
  rawBody: string | Buffer;
  paystackSignatureHeader?: string | null;
  legacySignatureHeader?: string | null;
  nowSeconds?: number;
}): { scheme: "paystack-signature" | "x-paystack-signature"; kid?: string } {
  const raw = typeof input.rawBody === "string" ? Buffer.from(input.rawBody, "utf8") : input.rawBody;
  const modern = (input.paystackSignatureHeader || "").trim();
  const legacy = (input.legacySignatureHeader || "").trim();
  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);

  if (modern) {
    const secret = paystackWebhookSigningSecret();
    if (!secret) {
      throw new AppError(
        503,
        "Paystack-Signature was sent, but PAYSTACK_WEBHOOK_SECRET (whsec_…) is not configured",
      );
    }
    const kid = verifyModernPaystackSignature(raw, modern, [secret], now);
    if (!kid) throw new AppError(401, "Invalid Paystack signature");
    return { scheme: "paystack-signature", kid };
  }

  const secretKey = paystackSecret();
  if (!secretKey) throw new AppError(503, "Paystack webhook secret is not configured");
  if (!legacy || !paystackSignaturesMatch(secretKey, raw, legacy)) {
    throw new AppError(401, "Invalid Paystack signature");
  }
  return { scheme: "x-paystack-signature" };
}

/** Returns matching key id (`whk_…`) or null. */
function verifyModernPaystackSignature(
  rawBody: Buffer,
  header: string,
  secrets: string[],
  nowSeconds: number,
): string | null {
  let t: number | null = null;
  const entries: Array<{ kid: string; hex: string }> = [];
  for (const part of header.split(",")) {
    const i = part.indexOf("=");
    if (i === -1) continue;
    const key = part.slice(0, i).trim();
    const value = part.slice(i + 1).trim();
    if (key === "t") {
      if (t !== null || !/^\d+$/.test(value)) return null;
      t = Number(value);
    } else if (key === "v1") {
      const j = value.indexOf(":");
      if (j === -1) continue;
      entries.push({ kid: value.slice(0, j), hex: value.slice(j + 1) });
    }
  }
  if (t === null || entries.length === 0) return null;
  if (Math.abs(nowSeconds - t) > PAYSTACK_SIGNATURE_TOLERANCE_SECONDS) return null;

  for (const secret of secrets) {
    const expected = createHmac("sha512", secret).update(`${t}.`).update(rawBody).digest();
    for (const { kid, hex } of entries) {
      if (!/^[0-9a-f]{128}$/.test(hex)) continue;
      const provided = Buffer.from(hex, "hex");
      if (provided.length !== expected.length) continue;
      if (timingSafeEqual(expected, provided)) return kid;
    }
  }
  return null;
}

/** Build a test/modern header for local verification suites. */
export function signPaystackWebhookBody(rawBody: string | Buffer, secret: string, options?: { t?: number; kid?: string }): string {
  const t = options?.t ?? Math.floor(Date.now() / 1000);
  const kid = options?.kid || "whk_test";
  const raw = typeof rawBody === "string" ? Buffer.from(rawBody, "utf8") : rawBody;
  const hex = createHmac("sha512", secret).update(`${t}.`).update(raw).digest("hex");
  return `t=${t},v1=${kid}:${hex}`;
}

/**
 * Effective payment mode: PAYMENT_MODE env overrides the admin desk DB setting.
 * Use this everywhere checkout / preview gates are enforced.
 */
export function effectivePaymentMode(): string {
  const fromEnv = process.env.PAYMENT_MODE?.trim().toLowerCase();
  if (fromEnv === "disabled" || fromEnv === "sandbox" || fromEnv === "live") return fromEnv;
  return setting("payment_mode", "disabled");
}

/** @deprecated Prefer effectivePaymentMode — kept as internal alias. */
function paymentMode(): string {
  return effectivePaymentMode();
}

export function paymentModeSources(): {
  effective: string;
  env: string | null;
  desk: string;
  envOverridesDesk: boolean;
} {
  const envRaw = process.env.PAYMENT_MODE?.trim().toLowerCase() || null;
  const env = envRaw === "disabled" || envRaw === "sandbox" || envRaw === "live" ? envRaw : null;
  const desk = setting("payment_mode", "disabled");
  return {
    effective: effectivePaymentMode(),
    env,
    desk,
    envOverridesDesk: Boolean(env),
  };
}

function assertPaystackReady(): string {
  // Honest gate: PAYMENT_PROVIDER + secret + sandbox|live — never enable on provider=none alone.
  const status = paymentProviderStatus();
  if (!status.enabled) {
    throw new AppError(503, status.reason);
  }
  const secret = paystackSecret();
  if (!secret) throw new AppError(503, "Paystack is not configured. Set PAYSTACK_SECRET_KEY before taking payments.");
  return secret;
}

function feeBpsSetting(key: "marketplace_commission_bps" | "ticket_service_fee_bps"): number {
  const raw = setting(key, "").trim();
  if (!raw || !/^\d+$/.test(raw)) return 0;
  return Number(raw);
}

/** Public fee readout for organiser/seller honesty copy (basis points → percent). */
export function platformFeeSummary(): {
  marketplaceCommissionBps: number;
  ticketServiceFeeBps: number;
  marketplaceCommissionPercent: number;
  ticketServiceFeePercent: number;
} {
  ensureReady();
  const marketplaceCommissionBps = feeBpsSetting("marketplace_commission_bps");
  const ticketServiceFeeBps = feeBpsSetting("ticket_service_fee_bps");
  return {
    marketplaceCommissionBps,
    ticketServiceFeeBps,
    marketplaceCommissionPercent: marketplaceCommissionBps / 100,
    ticketServiceFeePercent: ticketServiceFeeBps / 100,
  };
}

/** Estimate net after platform fee — display only; ledger uses the same bps at fulfilment. */
export function estimateNetAfterFee(grossCents: number, feeBps: number): { feeCents: number; netCents: number } {
  const feeCents = Math.round((Math.max(0, grossCents) * Math.max(0, feeBps)) / 10_000);
  return { feeCents, netCents: Math.max(grossCents - feeCents, 0) };
}

/** Record an owed payout stub. Never marks paid_offline — that is an explicit admin action. */
function insertPayoutObligation(input: {
  beneficiaryUserId: string;
  referenceType: "order" | "ticket";
  referenceId: string;
  grossCents: number;
  feeBps: number;
  stamp: string;
}): void {
  const existing = get<{ id: string }>(
    "SELECT id FROM payout_obligations WHERE reference_type = ? AND reference_id = ?",
    input.referenceType,
    input.referenceId,
  );
  if (existing) return;
  const feeCents = Math.round((input.grossCents * input.feeBps) / 10_000);
  const netCents = Math.max(input.grossCents - feeCents, 0);
  run(
    `INSERT INTO payout_obligations
      (id, beneficiary_user_id, reference_type, reference_id, gross_cents, fee_cents, net_cents, status, created_at, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'owed', ?, NULL)`,
    newId(),
    input.beneficiaryUserId,
    input.referenceType,
    input.referenceId,
    input.grossCents,
    feeCents,
    netCents,
    input.stamp,
  );
}

export function markPayoutObligationPaidOffline(user: SessionUser, obligationId: string, notes?: string | null): void {
  ensureReady();
  if (!hasPermission(user.id, "payments.reconcile") && !hasPermission(user.id, "admin.access")) {
    throw new AppError(403, "You do not have permission to do that");
  }
  const note = notes?.trim() || "";
  if (!note) throw new AppError(400, "Add an audit note for the offline payout");
  const row = get<{ id: string; status: string }>("SELECT id, status FROM payout_obligations WHERE id = ?", obligationId);
  if (!row) throw new AppError(404, "Payout obligation not found");
  if (row.status === "paid_offline") return;
  if (row.status === "cancelled") throw new AppError(409, "A cancelled obligation cannot be marked paid offline");
  if (row.status === "transfer_pending" || row.status === "transfer_success") {
    throw new AppError(409, "This obligation is on a provider transfer path — do not mark paid_offline");
  }
  const stamp = new Date().toISOString();
  run(
    "UPDATE payout_obligations SET status = 'paid_offline', notes = ? WHERE id = ?",
    `${note} · marked ${stamp}`,
    obligationId,
  );
  audit(user.id, "payout.paid_offline", "payout_obligation", obligationId, { previous: row.status, notes: note });
}

function paystackTransfersEnabled(): boolean {
  return /^(1|true|yes)$/i.test(String(process.env.PAYSTACK_TRANSFERS_ENABLED || "").trim());
}

export type PaystackTransferCapability = {
  transfersFlagEnabled: boolean;
  secretConfigured: boolean;
  webhookSecretConfigured: boolean;
  paymentMode: string;
  /** True only when flag + secret + sandbox|live — still does not mean a transfer was sent. */
  canAttemptTransferApi: boolean;
  blockers: string[];
  notes: string[];
};

/**
 * Investigate whether this deployment could call Paystack Transfer APIs.
 * Does not create recipients or move money.
 */
export function inspectPaystackTransferCapability(): PaystackTransferCapability {
  ensureReady();
  const blockers: string[] = [];
  const notes: string[] = [
    "ZA recipients use type=basa via POST /transferrecipient; transfers use POST /transfer with source=balance.",
    "Actual transfers stay disabled until PAYSTACK_TRANSFERS_ENABLED=true and owner authorisation.",
  ];
  const transfersFlagEnabled = paystackTransfersEnabled();
  const secretConfigured = Boolean(paystackSecret());
  const webhookSecretConfigured = Boolean(paystackWebhookSigningSecret());
  const mode = paymentMode();
  if (!transfersFlagEnabled) blockers.push("PAYSTACK_TRANSFERS_ENABLED is not true");
  if (!secretConfigured) blockers.push("PAYSTACK_SECRET_KEY is unset");
  if (mode === "disabled") blockers.push("payment_mode/PAYMENT_MODE is disabled");
  if (mode === "live") notes.push("Live Transfer would debit the Paystack balance — require explicit owner approval before enabling.");
  if (!webhookSecretConfigured) notes.push("PAYSTACK_WEBHOOK_SECRET unset — transfer.success / transfer.failed webhooks cannot be verified yet.");
  return {
    transfersFlagEnabled,
    secretConfigured,
    webhookSecretConfigured,
    paymentMode: mode,
    canAttemptTransferApi: transfersFlagEnabled && secretConfigured && mode !== "disabled",
    blockers,
    notes,
  };
}

/**
 * Paystack Transfer entry point (ZA basa). Honest 501 while PAYSTACK_TRANSFERS_ENABLED is off.
 * When enabled: creates/reuses transfer recipient, initiates transfer, stores provider ids — never auto-enabled.
 */
export async function schedulePaystackTransfer(user: SessionUser, obligationId: string): Promise<{
  obligationId: string;
  transferCode: string;
  transferStatus: string;
  recipientCode: string;
}> {
  ensureReady();
  if (!hasPermission(user.id, "payments.reconcile") && !hasPermission(user.id, "admin.access")) {
    throw new AppError(403, "You do not have permission to do that");
  }
  const capability = inspectPaystackTransferCapability();
  if (!capability.canAttemptTransferApi) {
    throw new AppError(
      501,
      `Paystack Transfer is not authorised (${capability.blockers.join("; ") || "blocked"}). Settle owed lines with offline EFT and mark paid_offline.`,
    );
  }
  const secret = assertPaystackReady();
  const obligation = get<{
    id: string;
    beneficiary_user_id: string;
    status: string;
    net_cents: number;
    provider_transfer_id: string | null;
    transfer_status: string | null;
  }>(
    `SELECT id, beneficiary_user_id, status, net_cents, provider_transfer_id, transfer_status
     FROM payout_obligations WHERE id = ?`,
    obligationId,
  );
  if (!obligation) throw new AppError(404, "Payout obligation not found");
  if (obligation.status === "paid_offline") throw new AppError(409, "Obligation already marked paid_offline");
  if (obligation.status === "cancelled") throw new AppError(409, "Cancelled obligation cannot be transferred");
  if (obligation.status === "transfer_success") {
    return {
      obligationId: obligation.id,
      transferCode: obligation.provider_transfer_id || "",
      transferStatus: "success",
      recipientCode: "",
    };
  }
  if (obligation.net_cents < 100) throw new AppError(400, "Transfer amount must be at least R1.00");

  const bank = get<{
    account_name: string;
    bank_code: string | null;
    account_number: string;
    kyc_status: string;
    provider_recipient_code: string | null;
  }>(
    `SELECT account_name, bank_code, account_number, COALESCE(kyc_status, 'unverified') as kyc_status, provider_recipient_code
     FROM payout_bank_profiles WHERE user_id = ?`,
    obligation.beneficiary_user_id,
  );
  if (!bank) throw new AppError(409, "Beneficiary has no payout bank profile");
  if (!bank.bank_code?.trim()) throw new AppError(409, "Beneficiary bank_code is required for Paystack Transfer (ZA)");
  if (bank.kyc_status !== "reviewed_offline") {
    throw new AppError(409, "Beneficiary bank profile must be reviewed_offline before Transfer");
  }

  let recipientCode = bank.provider_recipient_code?.trim() || "";
  if (!recipientCode) {
    const recipientRes = await fetch("https://api.paystack.co/transferrecipient", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        type: "basa",
        name: bank.account_name,
        account_number: bank.account_number,
        bank_code: bank.bank_code.trim(),
        currency: "ZAR",
      }),
    });
    const recipientJson = (await recipientRes.json()) as {
      status?: boolean;
      message?: string;
      data?: { recipient_code?: string };
    };
    if (!recipientRes.ok || !recipientJson.status || !recipientJson.data?.recipient_code) {
      throw new AppError(502, recipientJson.message || "Paystack transfer recipient create failed");
    }
    recipientCode = recipientJson.data.recipient_code;
    run(
      "UPDATE payout_bank_profiles SET provider_recipient_code = ?, updated_at = ? WHERE user_id = ?",
      recipientCode,
      new Date().toISOString(),
      obligation.beneficiary_user_id,
    );
  }

  const reference = `payout_${obligation.id.replace(/[^a-z0-9]/gi, "").slice(0, 24)}_${Date.now().toString(36)}`.toLowerCase();
  const transferRes = await fetch("https://api.paystack.co/transfer", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      source: "balance",
      amount: obligation.net_cents,
      recipient: recipientCode,
      reason: `Rustenburg Today payout ${obligation.id}`,
      reference,
      currency: "ZAR",
    }),
  });
  const transferJson = (await transferRes.json()) as {
    status?: boolean;
    message?: string;
    data?: { transfer_code?: string; status?: string; id?: number };
  };
  if (!transferRes.ok || !transferJson.status || !transferJson.data?.transfer_code) {
    throw new AppError(502, transferJson.message || "Paystack transfer initiate failed");
  }
  const stamp = new Date().toISOString();
  const transferStatus = String(transferJson.data.status || "pending").toLowerCase();
  const mapped =
    transferStatus === "success" || transferStatus === "successful"
      ? "transfer_success"
      : transferStatus === "failed" || transferStatus === "reversed"
        ? "transfer_failed"
        : "transfer_pending";
  run(
    `UPDATE payout_obligations
     SET status = ?, provider_transfer_id = ?, transfer_status = ?, transfer_updated_at = ?
     WHERE id = ?`,
    mapped,
    transferJson.data.transfer_code,
    transferStatus,
    stamp,
    obligation.id,
  );
  audit(user.id, "payout.transfer.scheduled", "payout_obligation", obligation.id, {
    transfer_code: transferJson.data.transfer_code,
    transfer_status: transferStatus,
    recipient_code: recipientCode,
    reference,
  });
  return {
    obligationId: obligation.id,
    transferCode: transferJson.data.transfer_code,
    transferStatus,
    recipientCode,
  };
}

export function listOwedPayoutObligations(limit = 50): Array<{
  id: string;
  beneficiary_user_id: string;
  reference_type: string;
  reference_id: string;
  gross_cents: number;
  fee_cents: number;
  net_cents: number;
  status: string;
  created_at: string;
  notes: string | null;
}> {
  ensureReady();
  return all(
    `SELECT id, beneficiary_user_id, reference_type, reference_id, gross_cents, fee_cents, net_cents, status, created_at, notes
     FROM payout_obligations
     WHERE status = 'owed'
     ORDER BY created_at ASC
     LIMIT ?`,
    Math.min(Math.max(limit, 1), 200),
  );
}

export type SellerPayoutObligation = {
  id: string;
  reference_type: string;
  reference_id: string;
  gross_cents: number;
  fee_cents: number;
  net_cents: number;
  /** owed | paid_offline | cancelled — "scheduled" in UI copy means owed, awaiting offline bank transfer */
  status: string;
  created_at: string;
  notes: string | null;
};

/** @deprecated Prefer SellerPayoutObligation */
export type MyPayoutObligation = SellerPayoutObligation;

/**
 * Seller/organiser statement lines for one beneficiary.
 * Honest ledger only: obligations stay owed until an admin marks paid_offline.
 * No Paystack Transfer / automatic bank payout exists yet — bank settlement stays offline.
 * Remaining provider Transfer / settlement work: WAVE_1_COMPLETION_REGISTER.md.
 */
export function listMyPayoutObligations(userId: string, limit = 100): SellerPayoutObligation[] {
  ensureReady();
  if (!userId.trim()) return [];
  return all(
    `SELECT id, reference_type, reference_id, gross_cents, fee_cents, net_cents, status, created_at, notes
     FROM payout_obligations
     WHERE beneficiary_user_id = ?
     ORDER BY CASE status WHEN 'owed' THEN 0 WHEN 'paid_offline' THEN 1 ELSE 2 END, created_at DESC
     LIMIT ?`,
    userId,
    Math.min(Math.max(limit, 1), 200),
  );
}

/** Alias used by the account seller statement tab. */
export function listBeneficiaryPayoutObligations(userId: string): SellerPayoutObligation[] {
  return listMyPayoutObligations(userId);
}

export type PayoutBalanceSummary = {
  owedCount: number;
  owedNetCents: number;
  owedGrossCents: number;
  paidOfflineCount: number;
  paidOfflineNetCents: number;
  /** True when a bank profile exists (any kyc_status). Not a Transfer claim. */
  bankProfileOnFile: boolean;
  bankKycStatus: PayoutBankKycStatus | null;
  /** Eligible for offline EFT mark only — never invents Paystack Transfer readiness. */
  offlineSettlementEligible: boolean;
  offlineEligibilityReason: string;
  transferProviderReady: boolean;
  transferProviderReason: string;
};

/**
 * Seller/organiser payout balance + offline eligibility.
 * Transfer stays off until PAYSTACK_TRANSFERS_ENABLED and credentials allow schedulePaystackTransfer.
 */
export function payoutBalanceSummary(userId: string): PayoutBalanceSummary {
  ensureReady();
  const owed = get<{ count: number; net: number; gross: number }>(
    `SELECT COUNT(*) as count, COALESCE(SUM(net_cents), 0) as net, COALESCE(SUM(gross_cents), 0) as gross
     FROM payout_obligations WHERE beneficiary_user_id = ? AND status = 'owed'`,
    userId,
  );
  const paid = get<{ count: number; net: number }>(
    `SELECT COUNT(*) as count, COALESCE(SUM(net_cents), 0) as net
     FROM payout_obligations WHERE beneficiary_user_id = ? AND status = 'paid_offline'`,
    userId,
  );
  const bank = getPayoutBankProfileSummary(userId);
  const owedCount = Number(owed?.count ?? 0);
  const bankOnFile = Boolean(bank);
  let offlineSettlementEligible = false;
  let offlineEligibilityReason = "No owed obligations.";
  if (owedCount > 0 && !bankOnFile) {
    offlineEligibilityReason = "Owed obligations exist, but no payout bank profile is on file.";
  } else if (owedCount > 0 && bankOnFile && bank?.kyc_status !== "reviewed_offline") {
    offlineEligibilityReason =
      "Bank profile is on file but still unverified — admin should review offline before EFT; paid_offline still requires an audit note.";
    offlineSettlementEligible = true; // admin may still mark paid_offline after manual check
  } else if (owedCount > 0 && bankOnFile) {
    offlineSettlementEligible = true;
    offlineEligibilityReason = "Owed lines with a reviewed_offline bank profile — settle via offline EFT, then mark paid_offline.";
  }
  const capability = inspectPaystackTransferCapability();
  const transferProviderReady = false; // never claim ready until a successful authorised transfer path is proven
  const transferProviderReason = capability.canAttemptTransferApi
    ? "Transfer API flag is on — still disabled in UI until owner authorises a sandbox transfer test."
    : `Paystack Transfer disabled (${capability.blockers.join("; ") || "blocked"}). schedulePaystackTransfer returns 501.`;
  return {
    owedCount,
    owedNetCents: Number(owed?.net ?? 0),
    owedGrossCents: Number(owed?.gross ?? 0),
    paidOfflineCount: Number(paid?.count ?? 0),
    paidOfflineNetCents: Number(paid?.net ?? 0),
    bankProfileOnFile: bankOnFile,
    bankKycStatus: bank?.kyc_status ?? null,
    offlineSettlementEligible,
    offlineEligibilityReason,
    transferProviderReady,
    transferProviderReason,
  };
}

export type PayoutAuditEntry = {
  id: string;
  actor_id: string | null;
  action: string;
  resource_id: string;
  metadata: string;
  created_at: string;
};

/** Recent payout-related audit rows for admin reconciliation. */
export function listPayoutAuditHistory(limit = 40): PayoutAuditEntry[] {
  ensureReady();
  return all(
    `SELECT id, actor_id, action, resource_id, metadata, created_at
     FROM audit_logs
     WHERE action LIKE 'payout%' OR action LIKE 'payout_bank%' OR action = 'ticket.refund.processed_offline'
     ORDER BY created_at DESC
     LIMIT ?`,
    Math.min(Math.max(limit, 1), 200),
  );
}

/**
 * Confirm an owed obligation is linked to a verified payment + beneficiary.
 * Does not authorize Transfer.
 */
export function reconcilePayoutObligation(obligationId: string): {
  ok: boolean;
  obligation: Record<string, unknown> | null;
  payment: Record<string, unknown> | null;
  reason: string;
} {
  ensureReady();
  const obligation = get<Record<string, unknown>>(
    `SELECT id, beneficiary_user_id, reference_type, reference_id, gross_cents, fee_cents, net_cents, status,
            provider_transfer_id, transfer_status, transfer_updated_at, created_at, notes
     FROM payout_obligations WHERE id = ?`,
    obligationId,
  );
  if (!obligation) return { ok: false, obligation: null, payment: null, reason: "Obligation not found" };
  const payment = get<Record<string, unknown>>(
    `SELECT id, user_id, provider, amount_cents, status, provider_reference, verified_at
     FROM payments
     WHERE reference_type = ? AND reference_id = ? AND status IN ('verified', 'partially_refunded', 'refunded')
     ORDER BY created_at DESC LIMIT 1`,
    String(obligation.reference_type),
    String(obligation.reference_id),
  );
  if (!payment) {
    return { ok: false, obligation, payment: null, reason: "No verified payment row linked to this obligation reference" };
  }
  if (Number(payment.amount_cents) !== Number(obligation.gross_cents)) {
    return {
      ok: false,
      obligation,
      payment,
      reason: `Gross mismatch: obligation ${obligation.gross_cents} vs payment ${payment.amount_cents}`,
    };
  }
  return { ok: true, obligation, payment, reason: "Obligation gross matches a verified payment for the same reference" };
}

/** unverified = seller-entered only; reviewed_offline = admin checked for EFT — never Paystack KYC. */
export type PayoutBankKycStatus = "unverified" | "reviewed_offline";

export type PayoutBankProfilePublic = {
  account_name: string;
  bank_name: string;
  bank_code: string | null;
  account_last4: string;
  kyc_status: PayoutBankKycStatus;
  updated_at: string;
  /** True when a profile row exists — not a KYC or Paystack recipient claim. */
  on_file: true;
};

export type PayoutBankProfileOwner = PayoutBankProfilePublic & {
  account_number: string;
};

function normalizeBankAccountNumber(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 6 || digits.length > 16) {
    throw new AppError(400, "Enter a bank account number between 6 and 16 digits");
  }
  return digits;
}

function normalizeBankCode(raw: string | null | undefined): string | null {
  const value = (raw || "").trim();
  if (!value) return null;
  if (!/^\d{3,10}$/.test(value)) throw new AppError(400, "Bank code must be 3–10 digits when provided");
  return value;
}

/**
 * Capture seller/organiser bank details for offline settlement and future Transfer readiness.
 * Does not create a Paystack recipient or move money.
 */
export function upsertPayoutBankProfile(
  user: SessionUser,
  input: { accountName: string; bankName: string; accountNumber: string; bankCode?: string | null },
): PayoutBankProfileOwner {
  ensureReady();
  assertActive(user);
  const accountName = input.accountName.trim().slice(0, 120);
  const bankName = input.bankName.trim().slice(0, 80);
  if (accountName.length < 2) throw new AppError(400, "Enter the account holder name");
  if (bankName.length < 2) throw new AppError(400, "Enter the bank name");
  const accountNumber = normalizeBankAccountNumber(input.accountNumber);
  const bankCode = normalizeBankCode(input.bankCode);
  const last4 = accountNumber.slice(-4);
  const stamp = new Date().toISOString();
  const existing = get<{ user_id: string }>("SELECT user_id FROM payout_bank_profiles WHERE user_id = ?", user.id);
  if (existing) {
    run(
      `UPDATE payout_bank_profiles
       SET account_name = ?, bank_name = ?, bank_code = ?, account_number = ?, account_last4 = ?, kyc_status = 'unverified', updated_at = ?
       WHERE user_id = ?`,
      accountName,
      bankName,
      bankCode,
      accountNumber,
      last4,
      stamp,
      user.id,
    );
  } else {
    run(
      `INSERT INTO payout_bank_profiles
        (user_id, account_name, bank_name, bank_code, account_number, account_last4, kyc_status, updated_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'unverified', ?, ?)`,
      user.id,
      accountName,
      bankName,
      bankCode,
      accountNumber,
      last4,
      stamp,
      stamp,
    );
  }
  audit(user.id, existing ? "payout_bank.update" : "payout_bank.create", "payout_bank_profile", user.id, {
    bank_name: bankName,
    bank_code: bankCode,
    account_last4: last4,
    kyc_status: "unverified",
  });
  return {
    on_file: true,
    account_name: accountName,
    bank_name: bankName,
    bank_code: bankCode,
    account_number: accountNumber,
    account_last4: last4,
    kyc_status: "unverified",
    updated_at: stamp,
  };
}

function mapBankRow(row: {
  account_name: string;
  bank_name: string;
  bank_code: string | null;
  account_last4: string;
  kyc_status: string;
  updated_at: string;
  account_number?: string;
}): PayoutBankProfileOwner | PayoutBankProfilePublic {
  const kyc: PayoutBankKycStatus = row.kyc_status === "reviewed_offline" ? "reviewed_offline" : "unverified";
  const base: PayoutBankProfilePublic = {
    on_file: true,
    account_name: row.account_name,
    bank_name: row.bank_name,
    bank_code: row.bank_code,
    account_last4: row.account_last4,
    kyc_status: kyc,
    updated_at: row.updated_at,
  };
  if (typeof row.account_number === "string") return { ...base, account_number: row.account_number };
  return base;
}

/** Owner view of their payout bank profile (full account number). */
export function getMyPayoutBankProfile(userId: string): PayoutBankProfileOwner | null {
  ensureReady();
  if (!userId.trim()) return null;
  const row = get<{
    account_name: string;
    bank_name: string;
    bank_code: string | null;
    account_number: string;
    account_last4: string;
    kyc_status: string;
    updated_at: string;
  }>(
    `SELECT account_name, bank_name, bank_code, account_number, account_last4, COALESCE(kyc_status, 'unverified') as kyc_status, updated_at
     FROM payout_bank_profiles WHERE user_id = ?`,
    userId,
  );
  if (!row) return null;
  return mapBankRow(row) as PayoutBankProfileOwner;
}

/** Masked profile for admin payout desks — never invents KYC or Transfer readiness. */
export function getPayoutBankProfileSummary(userId: string): PayoutBankProfilePublic | null {
  ensureReady();
  if (!userId.trim()) return null;
  const row = get<{
    account_name: string;
    bank_name: string;
    bank_code: string | null;
    account_last4: string;
    kyc_status: string;
    updated_at: string;
  }>(
    `SELECT account_name, bank_name, bank_code, account_last4, COALESCE(kyc_status, 'unverified') as kyc_status, updated_at
     FROM payout_bank_profiles WHERE user_id = ?`,
    userId,
  );
  if (!row) return null;
  return mapBankRow(row) as PayoutBankProfilePublic;
}

/**
 * Admin offline EFT review only. Does not create a Paystack recipient or claim provider KYC.
 */
export function markPayoutBankReviewedOffline(actor: SessionUser, beneficiaryUserId: string, notes?: string | null): void {
  ensureReady();
  if (!hasPermission(actor.id, "payments.reconcile") && !hasPermission(actor.id, "admin.access")) {
    throw new AppError(403, "You do not have permission to do that");
  }
  const note = notes?.trim() || "";
  if (!note) throw new AppError(400, "Add an audit note for the offline bank review");
  const row = get<{ user_id: string }>("SELECT user_id FROM payout_bank_profiles WHERE user_id = ?", beneficiaryUserId);
  if (!row) throw new AppError(404, "No payout bank profile on file for this beneficiary");
  const stamp = new Date().toISOString();
  run("UPDATE payout_bank_profiles SET kyc_status = 'reviewed_offline', updated_at = ? WHERE user_id = ?", stamp, beneficiaryUserId);
  audit(actor.id, "payout_bank.reviewed_offline", "payout_bank_profile", beneficiaryUserId, { notes: note, at: stamp });
}

/** Admin offline EFT helper — full account number only for payments.reconcile / admin.access. */
export function getPayoutBankProfileForSettlement(actor: SessionUser, beneficiaryUserId: string): PayoutBankProfileOwner | null {
  ensureReady();
  if (!hasPermission(actor.id, "payments.reconcile") && !hasPermission(actor.id, "admin.access")) {
    throw new AppError(403, "You do not have permission to do that");
  }
  return getMyPayoutBankProfile(beneficiaryUserId);
}

function csvEscape(value: string): string {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

/** CSV string for seller/organiser statement download (account billing). */
export function listMyPayoutObligationsCsv(userId: string, limit = 100): string {
  const rows = listMyPayoutObligations(userId, limit);
  const header = ["id", "reference_type", "reference_id", "gross_cents", "fee_cents", "net_cents", "status", "created_at", "notes"];
  const lines = [header.join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.id,
        row.reference_type,
        row.reference_id,
        String(row.gross_cents),
        String(row.fee_cents),
        String(row.net_cents),
        row.status,
        row.created_at,
        row.notes ?? "",
      ]
        .map((cell) => csvEscape(cell))
        .join(","),
    );
  }
  return `${lines.join("\n")}\n`;
}

export function fulfilVerifiedPayment(
  referenceType: PaymentReferenceType,
  referenceId: string,
  amountCents: number,
  provider: string,
  providerEventId: string,
  userId?: string | null,
): { status: "processed" | "duplicate" } {
  ensureReady();
  const existing = get("SELECT id FROM payment_webhook_events WHERE provider_event_id = ?", providerEventId);
  if (existing) return { status: "duplicate" };
  const stamp = new Date().toISOString();
  let ticketOrderId: string | null = null;
  transaction(() => {
    const inserted = run(
      "INSERT INTO payment_webhook_events (id, provider, provider_event_id, payload_reference, processing_status, processed_at, created_at) VALUES (?, ?, ?, ?, 'processed', ?, ?)",
      newId(),
      provider,
      providerEventId,
      referenceId,
      stamp,
      stamp,
    );
    if (!inserted) return;
    if (referenceType === "order") {
      const order = get<{ total_cents: number; buyer_id: string; seller_id: string; payment_status: string }>(
        "SELECT total_cents, buyer_id, seller_id, payment_status FROM marketplace_orders WHERE id = ?",
        referenceId,
      );
      if (!order) throw new AppError(404, "Order not found");
      if (order.payment_status === "paid") return;
      if (order.total_cents !== amountCents) throw new AppError(409, "Amount does not match the order");
      run("UPDATE marketplace_orders SET payment_status = 'paid', order_status = 'paid', updated_at = ? WHERE id = ?", stamp, referenceId);
      run(
        "INSERT INTO payments (id, user_id, reference_type, reference_id, provider, provider_reference, amount_cents, currency, status, verified_at, created_at) VALUES (?, ?, 'order', ?, ?, ?, ?, 'ZAR', 'verified', ?, ?)",
        newId(),
        userId || order.buyer_id,
        referenceId,
        provider,
        providerEventId,
        amountCents,
        stamp,
        stamp,
      );
      insertPayoutObligation({
        beneficiaryUserId: order.seller_id,
        referenceType: "order",
        referenceId,
        grossCents: amountCents,
        feeBps: feeBpsSetting("marketplace_commission_bps"),
        stamp,
      });
    } else if (referenceType === "course") {
      const enrolment = get<{ user_id: string; course_id: string }>("SELECT e.user_id, e.course_id FROM course_enrolments e WHERE e.id = ?", referenceId);
      const course = enrolment ? get<{ price_cents: number }>("SELECT price_cents FROM courses WHERE id = ?", enrolment.course_id) : undefined;
      if (!enrolment || !course) throw new AppError(404, "Enrolment not found");
      if (course.price_cents !== amountCents) throw new AppError(409, "Amount does not match the course");
      run("UPDATE course_enrolments SET enrolment_status = 'active' WHERE id = ?", referenceId);
      run(
        "INSERT INTO payments (id, user_id, reference_type, reference_id, provider, provider_reference, amount_cents, status, verified_at, created_at) VALUES (?, ?, 'course', ?, ?, ?, ?, 'verified', ?, ?)",
        newId(),
        userId || enrolment.user_id,
        referenceId,
        provider,
        providerEventId,
        amountCents,
        stamp,
        stamp,
      );
    } else if (referenceType === "ticket") {
      const order = get<{ user_id: string; amount_cents: number; payment_status: string; organiser_id: string }>(
        `SELECT o.user_id, o.amount_cents, o.payment_status, e.organiser_id
         FROM ticket_orders o
         JOIN events e ON e.id = o.event_id
         WHERE o.id = ?`,
        referenceId,
      );
      if (!order) throw new AppError(404, "Ticket order not found");
      if (order.payment_status === "paid") return;
      if (order.amount_cents !== amountCents) throw new AppError(409, "Amount does not match the ticket order");
      run("UPDATE ticket_orders SET payment_status = 'paid' WHERE id = ?", referenceId);
      run(
        "INSERT INTO payments (id, user_id, reference_type, reference_id, provider, provider_reference, amount_cents, currency, status, verified_at, created_at) VALUES (?, ?, 'ticket', ?, ?, ?, ?, 'ZAR', 'verified', ?, ?)",
        newId(),
        userId || order.user_id,
        referenceId,
        provider,
        providerEventId,
        amountCents,
        stamp,
        stamp,
      );
      insertPayoutObligation({
        beneficiaryUserId: order.organiser_id,
        referenceType: "ticket",
        referenceId,
        grossCents: amountCents,
        feeBps: feeBpsSetting("ticket_service_fee_bps"),
        stamp,
      });
      ticketOrderId = referenceId;
    } else if (referenceType === "subscription") {
      const subscription = get<{ user_id: string; amount_cents: number; status: string; billing_interval: string | null }>(
        "SELECT user_id, amount_cents, status, billing_interval FROM business_subscriptions WHERE id = ?",
        referenceId,
      );
      if (!subscription) throw new AppError(404, "Subscription not found");
      if (subscription.status === "active") return;
      if (subscription.amount_cents !== amountCents) throw new AppError(409, "Amount does not match the subscription");
      const periodEnd = new Date(stamp);
      if (subscription.billing_interval === "annual") periodEnd.setUTCDate(periodEnd.getUTCDate() + 365);
      else periodEnd.setUTCDate(periodEnd.getUTCDate() + 30);
      run(
        "UPDATE business_subscriptions SET status = 'active', paid_at = ?, period_end = ? WHERE id = ? AND status = 'unpaid'",
        stamp,
        periodEnd.toISOString(),
        referenceId,
      );
      run(
        "INSERT INTO payments (id, user_id, reference_type, reference_id, provider, provider_reference, amount_cents, currency, status, verified_at, created_at) VALUES (?, ?, 'subscription', ?, ?, ?, ?, 'ZAR', 'verified', ?, ?)",
        newId(),
        userId || subscription.user_id,
        referenceId,
        provider,
        providerEventId,
        amountCents,
        stamp,
        stamp,
      );
    } else {
      const campaign = get<{ advertiser_id: string; budget_cents: number }>("SELECT advertiser_id, budget_cents FROM advertising_campaigns WHERE id = ?", referenceId);
      if (!campaign) throw new AppError(404, "Campaign not found");
      if (campaign.budget_cents !== amountCents) throw new AppError(409, "Amount does not match the campaign");
      run("UPDATE advertising_campaigns SET payment_status = 'verified', status = CASE WHEN approval_status = 'approved' THEN 'live' ELSE status END, updated_at = ? WHERE id = ?", stamp, referenceId);
      run(
        "INSERT INTO payments (id, user_id, reference_type, reference_id, provider, provider_reference, amount_cents, status, verified_at, created_at) VALUES (?, ?, 'campaign', ?, ?, ?, ?, 'verified', ?, ?)",
        newId(),
        userId || campaign.advertiser_id,
        referenceId,
        provider,
        providerEventId,
        amountCents,
        stamp,
        stamp,
      );
    }
  });
  if (ticketOrderId) issueTicketCodes(ticketOrderId);
  audit(null, "payment.webhook", referenceType, referenceId, { event: providerEventId, provider });
  return { status: "processed" };
}

export function applyPaymentWebhook(rawBody: string, signature: string | null): { status: "processed" | "duplicate" } {
  ensureReady();
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!secret) throw new AppError(503, "Payment webhook secret is not configured");
  if (!signature || !signaturesMatch(secret, rawBody, signature)) throw new AppError(401, "Invalid payment signature");
  const payload = payloadSchema.parse(JSON.parse(rawBody));
  return fulfilVerifiedPayment(
    payload.reference_type,
    payload.reference_id,
    payload.amount_cents,
    "sandbox",
    payload.event_id,
  );
}

export function resolvePayable(
  referenceType: PaymentReferenceType,
  referenceId: string,
  userId: string,
): { amountCents: number; ownerId: string } {
  ensureReady();
  if (referenceType === "order") {
    const order = get<{ total_cents: number; buyer_id: string; payment_status: string }>(
      "SELECT total_cents, buyer_id, payment_status FROM marketplace_orders WHERE id = ?",
      referenceId,
    );
    if (!order) throw new AppError(404, "Order not found");
    if (order.buyer_id !== userId) throw new AppError(403, "This is not your order");
    if (order.payment_status === "paid") throw new AppError(409, "This order is already paid");
    return { amountCents: order.total_cents, ownerId: order.buyer_id };
  }
  if (referenceType === "course") {
    const enrolment = get<{ user_id: string; course_id: string }>("SELECT user_id, course_id FROM course_enrolments WHERE id = ?", referenceId);
    const course = enrolment ? get<{ price_cents: number }>("SELECT price_cents FROM courses WHERE id = ?", enrolment.course_id) : undefined;
    if (!enrolment || !course) throw new AppError(404, "Enrolment not found");
    if (enrolment.user_id !== userId) throw new AppError(403, "This is not your enrolment");
    if (!course.price_cents || course.price_cents <= 0) throw new AppError(400, "This course has no payable price");
    return { amountCents: course.price_cents, ownerId: enrolment.user_id };
  }
  if (referenceType === "ticket") {
    const order = get<{ user_id: string; amount_cents: number; payment_status: string }>(
      "SELECT user_id, amount_cents, payment_status FROM ticket_orders WHERE id = ?",
      referenceId,
    );
    if (!order) throw new AppError(404, "Ticket order not found");
    if (order.user_id !== userId) throw new AppError(403, "This is not your ticket order");
    if (order.payment_status === "paid") throw new AppError(409, "This ticket order is already paid");
    return { amountCents: order.amount_cents, ownerId: order.user_id };
  }
  if (referenceType === "subscription") {
    const subscription = get<{ user_id: string; amount_cents: number; status: string }>(
      "SELECT user_id, amount_cents, status FROM business_subscriptions WHERE id = ?",
      referenceId,
    );
    if (!subscription) throw new AppError(404, "Subscription not found");
    if (subscription.user_id !== userId) throw new AppError(403, "This is not your subscription");
    if (subscription.status === "active") throw new AppError(409, "This subscription is already active");
    return { amountCents: subscription.amount_cents, ownerId: subscription.user_id };
  }
  const campaign = get<{ advertiser_id: string; budget_cents: number; payment_status: string }>(
    "SELECT advertiser_id, budget_cents, payment_status FROM advertising_campaigns WHERE id = ?",
    referenceId,
  );
  if (!campaign) throw new AppError(404, "Campaign not found");
  if (campaign.advertiser_id !== userId) throw new AppError(403, "This is not your campaign");
  if (campaign.payment_status === "verified") throw new AppError(409, "This campaign is already paid");
  return { amountCents: campaign.budget_cents, ownerId: campaign.advertiser_id };
}

type PaystackInitializeResponse = {
  status?: boolean;
  message?: string;
  data?: { authorization_url?: string; access_code?: string; reference?: string };
};

type PaystackVerifyResponse = {
  status?: boolean;
  message?: string;
  data?: {
    status?: string;
    amount?: number;
    currency?: string;
    reference?: string;
    id?: number;
    metadata?: { reference_type?: string; reference_id?: string; user_id?: string } | string | null;
  };
};

function parseMetadata(raw: unknown): { reference_type?: string; reference_id?: string; user_id?: string } {
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as { reference_type?: string; reference_id?: string; user_id?: string };
    } catch {
      return {};
    }
  }
  if (typeof raw === "object") return raw as { reference_type?: string; reference_id?: string; user_id?: string };
  return {};
}

export async function initializePaystackPayment(input: {
  email: string;
  amountCents: number;
  referenceType: PaymentReferenceType;
  referenceId: string;
  userId: string;
  callbackUrl: string;
}): Promise<{ authorizationUrl: string; accessCode: string; reference: string }> {
  ensureReady();
  const secret = assertPaystackReady();
  if (!input.email.trim()) throw new AppError(400, "A payer email is required");
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) throw new AppError(400, "Amount must be a positive whole number of cents");
  if (!input.callbackUrl.trim()) throw new AppError(400, "A callback URL is required");

  const stamp = new Date().toISOString();
  const reference = `rt_${input.referenceType}_${newId().replace(/-/g, "").slice(0, 20)}`;
  const pending = get<{ id: string }>(
    "SELECT id FROM payments WHERE reference_type = ? AND reference_id = ? AND provider = 'paystack' AND status = 'pending' ORDER BY created_at DESC LIMIT 1",
    input.referenceType,
    input.referenceId,
  );
  if (!pending) {
    run(
      "INSERT INTO payments (id, user_id, reference_type, reference_id, provider, provider_reference, amount_cents, currency, status, verified_at, created_at) VALUES (?, ?, ?, ?, 'paystack', ?, ?, 'ZAR', 'pending', NULL, ?)",
      newId(),
      input.userId,
      input.referenceType,
      input.referenceId,
      reference,
      input.amountCents,
      stamp,
    );
  } else {
    run("UPDATE payments SET provider_reference = ?, amount_cents = ? WHERE id = ?", reference, input.amountCents, pending.id);
  }

  let payload: PaystackInitializeResponse;
  try {
    const response = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: input.email.trim().toLowerCase(),
        amount: input.amountCents,
        currency: "ZAR",
        reference,
        callback_url: input.callbackUrl,
        metadata: {
          reference_type: input.referenceType,
          reference_id: input.referenceId,
          user_id: input.userId,
        },
      }),
      signal: AbortSignal.timeout(15000),
    });
    payload = (await response.json()) as PaystackInitializeResponse;
    if (!response.ok || !payload.status) {
      throw new AppError(502, payload.message || "Paystack could not start this payment");
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(502, "Paystack is unreachable");
  }

  const authorizationUrl = payload.data?.authorization_url;
  const accessCode = payload.data?.access_code;
  const returnedReference = payload.data?.reference || reference;
  if (!authorizationUrl || !accessCode) throw new AppError(502, "Paystack returned an incomplete initialize response");
  return { authorizationUrl, accessCode, reference: returnedReference };
}

export async function verifyPaystackTransaction(reference: string): Promise<{ status: "processed" | "duplicate" }> {
  ensureReady();
  const secret = assertPaystackReady();
  if (!reference.trim()) throw new AppError(400, "A payment reference is required");

  let payload: PaystackVerifyResponse;
  try {
    const response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference.trim())}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(15000),
    });
    payload = (await response.json()) as PaystackVerifyResponse;
    if (!response.ok || !payload.status) {
      throw new AppError(502, payload.message || "Paystack could not verify this payment");
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(502, "Paystack is unreachable");
  }

  const data = payload.data;
  if (!data || data.status !== "success") throw new AppError(409, "Paystack has not marked this payment as successful");
  if (data.currency !== "ZAR") throw new AppError(409, "Only ZAR payments are accepted");
  if (!Number.isInteger(data.amount) || (data.amount as number) <= 0) throw new AppError(409, "Paystack returned an invalid amount");

  const metadata = parseMetadata(data.metadata);
  const referenceType = referenceTypeSchema.parse(metadata.reference_type);
  const referenceId = z.string().uuid().parse(metadata.reference_id);
  const expected = resolvePayableAmount(referenceType, referenceId);
  if (expected !== data.amount) throw new AppError(409, "Amount does not match the payable item");

  const providerEventId = `paystack:verify:${data.id ?? data.reference ?? reference}`;
  return fulfilVerifiedPayment(referenceType, referenceId, data.amount as number, "paystack", providerEventId, metadata.user_id || null);
}

function resolvePayableAmount(referenceType: PaymentReferenceType, referenceId: string): number {
  if (referenceType === "order") {
    const order = get<{ total_cents: number }>("SELECT total_cents FROM marketplace_orders WHERE id = ?", referenceId);
    if (!order) throw new AppError(404, "Order not found");
    return order.total_cents;
  }
  if (referenceType === "course") {
    const enrolment = get<{ course_id: string }>("SELECT course_id FROM course_enrolments WHERE id = ?", referenceId);
    const course = enrolment ? get<{ price_cents: number }>("SELECT price_cents FROM courses WHERE id = ?", enrolment.course_id) : undefined;
    if (!enrolment || !course) throw new AppError(404, "Enrolment not found");
    return course.price_cents;
  }
  if (referenceType === "ticket") {
    const order = get<{ amount_cents: number }>("SELECT amount_cents FROM ticket_orders WHERE id = ?", referenceId);
    if (!order) throw new AppError(404, "Ticket order not found");
    return order.amount_cents;
  }
  if (referenceType === "subscription") {
    const subscription = get<{ amount_cents: number }>("SELECT amount_cents FROM business_subscriptions WHERE id = ?", referenceId);
    if (!subscription) throw new AppError(404, "Subscription not found");
    return subscription.amount_cents;
  }
  const campaign = get<{ budget_cents: number }>("SELECT budget_cents FROM advertising_campaigns WHERE id = ?", referenceId);
  if (!campaign) throw new AppError(404, "Campaign not found");
  return campaign.budget_cents;
}

export type PaystackWebhookHeaders = {
  /** Modern header: Paystack-Signature (whsec_ HMAC over `t.` + raw body). */
  paystackSignature?: string | null;
  /** Legacy header: X-Paystack-Signature / x-paystack-signature (secret key HMAC of raw body). */
  legacySignature?: string | null;
};

/**
 * Process a Paystack webhook from the exact raw body bytes/string.
 * Prefer Paystack-Signature; fall back to X-Paystack-Signature only when the modern header is absent.
 */
export function applyPaystackWebhook(
  rawBody: string,
  signatureOrHeaders: string | null | PaystackWebhookHeaders,
  options?: { nowSeconds?: number },
): { status: "processed" | "duplicate" | "ignored"; scheme?: "paystack-signature" | "x-paystack-signature" } {
  ensureReady();
  const headers: PaystackWebhookHeaders =
    typeof signatureOrHeaders === "string" || signatureOrHeaders == null
      ? { legacySignature: signatureOrHeaders, paystackSignature: null }
      : signatureOrHeaders;

  const verified = verifyPaystackRequestSignatures({
    rawBody,
    paystackSignatureHeader: headers.paystackSignature,
    legacySignatureHeader: headers.legacySignature,
    nowSeconds: options?.nowSeconds,
  });

  let payload: {
    event?: string;
    data?: {
      id?: number;
      reference?: string;
      amount?: number;
      currency?: string;
      status?: string;
      metadata?: { reference_type?: string; reference_id?: string; user_id?: string } | string | null;
    };
  };
  try {
    payload = JSON.parse(rawBody) as typeof payload;
  } catch {
    throw new AppError(400, "Paystack webhook body is not valid JSON");
  }
  if (payload.event !== "charge.success") return { status: "ignored", scheme: verified.scheme };
  const data = payload.data;
  if (!data) throw new AppError(400, "Paystack webhook is missing charge data");
  if (data.currency !== "ZAR") throw new AppError(409, "Only ZAR payments are accepted");
  if (!Number.isInteger(data.amount) || (data.amount as number) <= 0) throw new AppError(409, "Paystack returned an invalid amount");

  const metadata = parseMetadata(data.metadata);
  let referenceType: PaymentReferenceType;
  let referenceId: string;
  try {
    referenceType = referenceTypeSchema.parse(metadata.reference_type);
    referenceId = z.string().uuid().parse(metadata.reference_id);
  } catch {
    const pending = data.reference
      ? get<{ reference_type: PaymentReferenceType; reference_id: string; user_id: string }>(
          "SELECT reference_type, reference_id, user_id FROM payments WHERE provider = 'paystack' AND provider_reference = ? ORDER BY created_at DESC LIMIT 1",
          data.reference,
        )
      : undefined;
    if (!pending) throw new AppError(400, "Paystack charge is missing reference metadata");
    referenceType = pending.reference_type;
    referenceId = pending.reference_id;
  }

  const expected = resolvePayableAmount(referenceType, referenceId);
  if (expected !== data.amount) throw new AppError(409, "Amount does not match the payable item");

  const providerEventId = `paystack:charge:${data.id ?? data.reference ?? newId()}`;
  const result = fulfilVerifiedPayment(referenceType, referenceId, data.amount as number, "paystack", providerEventId, metadata.user_id || null);
  return { ...result, scheme: verified.scheme };
}

export function requestRefund(user: SessionUser, paymentId: string, amountCents: number, reason: string): string {
  ensureReady();
  requirePermission(user.id, "payments.reconcile");
  const payment = get<{ amount_cents: number; status: string }>("SELECT amount_cents, status FROM payments WHERE id = ?", paymentId);
  if (!payment || (payment.status !== "verified" && payment.status !== "partially_refunded")) {
    throw new AppError(400, "Only a verified or partially refunded payment can be refunded");
  }
  const already = get<{ c: number }>(
    `SELECT COALESCE(SUM(amount_cents), 0) as c FROM refunds
     WHERE payment_id = ? AND status IN ('requested', 'processed', 'processed_offline')`,
    paymentId,
  );
  const remaining = payment.amount_cents - Number(already?.c ?? 0);
  if (amountCents <= 0 || amountCents > remaining) throw new AppError(400, "Refund amount is not valid");
  const clean = reason.trim();
  if (!clean) throw new AppError(400, "Add a reason for the refund");
  const id = newId();
  run("INSERT INTO refunds (id, payment_id, amount_cents, reason, status, created_at) VALUES (?, ?, ?, ?, 'requested', ?)", id, paymentId, amountCents, clean, new Date().toISOString());
  audit(user.id, "refund.request", "refund", id);
  return id;
}

export function markRefundProcessed(user: SessionUser, refundId: string): void {
  ensureReady();
  requirePermission(user.id, "payments.reconcile");
  const refund = get<{ payment_id: string; amount_cents: number; status: string }>("SELECT payment_id, amount_cents, status FROM refunds WHERE id = ?", refundId);
  if (!refund) throw new AppError(404, "Refund not found");
  if (refund.status === "processed" || refund.status === "processed_offline") return;
  const stamp = new Date().toISOString();
  const payment = get<{ reference_type: string; reference_id: string; amount_cents: number }>("SELECT reference_type, reference_id, amount_cents FROM payments WHERE id = ?", refund.payment_id);
  transaction(() => {
    run("UPDATE refunds SET status = 'processed_offline', processed_at = ? WHERE id = ?", stamp, refundId);
    if (!payment) return;
    const refundedTotal = get<{ c: number }>(
      `SELECT COALESCE(SUM(amount_cents), 0) as c FROM refunds
       WHERE payment_id = ? AND status IN ('processed', 'processed_offline')`,
      refund.payment_id,
    );
    const total = Number(refundedTotal?.c ?? 0);
    if (total >= payment.amount_cents) {
      run("UPDATE payments SET status = 'refunded' WHERE id = ?", refund.payment_id);
      if (payment.reference_type === "order") {
        run("UPDATE marketplace_orders SET payment_status = 'refunded', order_status = 'refunded', updated_at = ? WHERE id = ?", stamp, payment.reference_id);
      }
      if (payment.reference_type === "ticket") {
        run("UPDATE ticket_orders SET payment_status = 'refunded' WHERE id = ?", payment.reference_id);
      }
    } else if (total > 0) {
      // Honest PARTIAL: seat-level offline refunds do not invent a full provider refund.
      run("UPDATE payments SET status = 'partially_refunded' WHERE id = ? AND status IN ('verified', 'partially_refunded')", refund.payment_id);
    }
  });
  audit(user.id, "refund.process", "refund", refundId);
}

export type RefundRequestedTicket = {
  id: string;
  code: string;
  order_id: string;
  amount_cents: number;
  quantity: number;
  event_title: string;
  buyer_user_id: string;
};

/** Issued tickets waiting for offline refund processing (buyer already requested). */
export function listRefundRequestedTickets(limit = 40): RefundRequestedTicket[] {
  ensureReady();
  return all(
    `SELECT i.id, i.code, i.order_id, o.amount_cents, o.quantity, e.title as event_title, i.user_id as buyer_user_id
     FROM issued_tickets i
     JOIN ticket_orders o ON o.id = i.order_id
     JOIN events e ON e.id = o.event_id
     WHERE i.status = 'refund_requested'
     ORDER BY i.id DESC
     LIMIT ?`,
    Math.min(Math.max(limit, 1), 200),
  );
}

/**
 * Admin path: ticket refund_requested → payments.requestRefund → markRefundProcessed (offline).
 * Full-order refunds (qty 1 or full remaining amount) flip payment/order; multi-seat partial amounts stay PARTIAL.
 * No Paystack refund API — bank/provider refund remains offline.
 */
export function processTicketRefundOffline(user: SessionUser, ticketCode: string, notes: string): string {
  ensureReady();
  if (!hasPermission(user.id, "payments.reconcile") && !hasPermission(user.id, "admin.access")) {
    throw new AppError(403, "You do not have permission to do that");
  }
  const clean = notes.trim();
  if (!clean) throw new AppError(400, "Add an audit note for the offline ticket refund");
  const ticket = get<{ id: string; status: string; order_id: string; code: string }>(
    "SELECT id, status, order_id, code FROM issued_tickets WHERE code = ?",
    ticketCode.trim(),
  );
  if (!ticket) throw new AppError(404, "Ticket not found");
  if (ticket.status !== "refund_requested") throw new AppError(409, "Only a refund-requested ticket can be processed offline");
  const order = get<{ id: string; amount_cents: number; quantity: number; payment_status: string }>(
    "SELECT id, amount_cents, quantity, payment_status FROM ticket_orders WHERE id = ?",
    ticket.order_id,
  );
  if (!order || order.payment_status !== "paid") throw new AppError(409, "Ticket order is not paid");
  const payment = get<{ id: string; amount_cents: number; status: string }>(
    `SELECT id, amount_cents, status FROM payments
     WHERE reference_type = 'ticket' AND reference_id = ? AND status IN ('verified', 'partially_refunded')
     ORDER BY created_at DESC LIMIT 1`,
    order.id,
  );
  if (!payment) throw new AppError(404, "Verified ticket payment not found");

  const alreadyRefunded = get<{ c: number }>(
    `SELECT COALESCE(SUM(amount_cents), 0) as c FROM refunds
     WHERE payment_id = ? AND status IN ('requested', 'processed', 'processed_offline')`,
    payment.id,
  );
  const remaining = payment.amount_cents - Number(alreadyRefunded?.c ?? 0);
  if (remaining <= 0) throw new AppError(409, "This payment has no refundable balance left");

  const openTickets = get<{ c: number }>(
    "SELECT COUNT(*) as c FROM issued_tickets WHERE order_id = ? AND status IN ('issued', 'refund_requested', 'checked_in')",
    order.id,
  );
  const openCount = Math.max(Number(openTickets?.c ?? 1), 1);
  // Proportional share; last open seat takes the remaining balance (honest PARTIAL until provider refunds exist).
  const share = openCount === 1 ? remaining : Math.min(remaining, Math.floor(payment.amount_cents / Math.max(order.quantity, 1)));
  if (share <= 0) throw new AppError(409, "Refund share is not valid");

  const refundId = requestRefund(user, payment.id, share, `Ticket ${ticket.code}: ${clean}`);
  markRefundProcessed(user, refundId);
  run("UPDATE issued_tickets SET status = 'refunded' WHERE id = ? AND status = 'refund_requested'", ticket.id);
  audit(user.id, "ticket.refund.processed_offline", "issued_ticket", ticket.id, {
    refundId,
    paymentId: payment.id,
    amountCents: share,
    notes: clean,
  });
  return refundId;
}

export function listPayments(): Array<Record<string, unknown>> {
  ensureReady();
  return all("SELECT id, reference_type, reference_id, provider, amount_cents, status, verified_at, created_at FROM payments ORDER BY created_at DESC LIMIT 100");
}

/** Invoice / payment history for one account from the payments table only. */
export function listUserPayments(userId: string): Array<{
  id: string;
  reference_type: string;
  reference_id: string;
  provider: string;
  amount_cents: number;
  currency: string;
  status: string;
  verified_at: string | null;
  created_at: string;
}> {
  ensureReady();
  return all(
    `SELECT id, reference_type, reference_id, provider, amount_cents, currency, status, verified_at, created_at
     FROM payments
     WHERE user_id = ?
     ORDER BY created_at DESC
     LIMIT 100`,
    userId,
  );
}

export function paymentProviderStatus(): {
  provider: string;
  enabled: boolean;
  reason: string;
  publicKeyConfigured: boolean;
  secretKeyConfigured: boolean;
  webhookSigningSecretConfigured: boolean;
  /** PAYSTACK_TRANSFERS_ENABLED — false keeps Transfer API at 501. */
  transfersEnabled: boolean;
  mode: string;
  modeSources: ReturnType<typeof paymentModeSources>;
} {
  ensureReady();
  const provider = process.env.PAYMENT_PROVIDER || "none";
  const modeSources = paymentModeSources();
  const mode = modeSources.effective;
  const payfast = Boolean(process.env.PAYFAST_MERCHANT_ID && process.env.PAYFAST_MERCHANT_KEY && process.env.PAYFAST_PASSPHRASE);
  const paystackKey = Boolean(paystackSecret());
  const publicKeyConfigured = Boolean(paystackPublicKey());
  const webhookSigningSecretConfigured = Boolean(paystackWebhookSigningSecret());
  const transfersEnabled = paystackTransfersEnabled();
  const baseFlags = {
    publicKeyConfigured,
    secretKeyConfigured: paystackKey,
    webhookSigningSecretConfigured,
    transfersEnabled,
    mode,
    modeSources,
  };

  if (provider === "none" || provider === "") {
    return {
      provider: "none",
      enabled: false,
      reason: "No payment provider is configured. Payments stay disabled.",
      ...baseFlags,
      secretKeyConfigured: paystackKey,
    };
  }
  if (provider === "paystack") {
    if (!paystackKey) {
      return {
        provider: "paystack",
        enabled: false,
        reason: "Paystack is named, but PAYSTACK_SECRET_KEY is not set. Payments stay disabled.",
        ...baseFlags,
        secretKeyConfigured: false,
      };
    }
    if (mode !== "sandbox" && mode !== "live") {
      return {
        provider: "paystack",
        enabled: false,
        reason: `Paystack credentials are present, but payment_mode is '${mode || "disabled"}'. Set payment_mode to sandbox or live to enable checkout.`,
        ...baseFlags,
        secretKeyConfigured: true,
      };
    }
    const webhookHint = webhookSigningSecretConfigured
      ? "Webhook signing secret (whsec_) is set for Paystack-Signature."
      : "PAYSTACK_WEBHOOK_SECRET unset — only legacy X-Paystack-Signature (secret key) will verify until whsec_ is configured.";
    return {
      provider: "paystack",
      enabled: true,
      reason: `Paystack is configured for ${mode} charges. ${webhookHint}`,
      ...baseFlags,
      secretKeyConfigured: true,
    };
  }
  if (provider === "payfast" && !payfast) {
    return {
      provider,
      enabled: false,
      reason: "PayFast is named, but the merchant id, key and passphrase are not all set. Payments stay disabled.",
      ...baseFlags,
      secretKeyConfigured: paystackKey,
    };
  }
  return {
    provider,
    enabled: false,
    reason: "Provider settings may be present, but no sandbox payment has succeeded. Payments stay disabled.",
    ...baseFlags,
    secretKeyConfigured: paystackKey,
  };
}
