import { all, get } from "./db";
import { AppError } from "./errors";
import { ensureReady } from "./init";
import { requirePermission } from "./permissions";
import { listExpiringSubscriptions, revenueLines, type ExpiringSubscription } from "./commercial";
import { paymentProviderStatus } from "./payments";
import { putSetting, setting } from "./store";
import type { SessionUser } from "./auth";

function tableExists(name: string): boolean {
  return Boolean(get<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?", name));
}

function countSql(sql: string, ...params: unknown[]): number {
  return Number(get<{ c: number }>(sql, ...params)?.c ?? 0);
}

export type FinanceSnapshot = {
  verifiedPayments: Array<{ reference_type: string; payments: number; cents: number }>;
  refunds: {
    requested: { count: number; cents: number };
    processed: { count: number; cents: number };
  };
  subscriptionsByAudienceStatus: Array<{ audience: string; status: string; count: number }>;
  /** Active/unpaid/preview counts per plan code for package management. */
  subscriptionsByPlan: Array<{ plan_code: string; name: string; audience: string; status: string; count: number }>;
  unpaidOrders: number;
  unpaidTicketOrders: number;
  /** Ticket holds released after the 15-minute unpaid window (payment_status = expired). */
  abandonedTicketHolds: number;
  /** Marketplace orders still unpaid more than 24 hours after creation (left unpaid; not auto-cancelled). */
  abandonedOrders: number;
  /** Seller/organiser payout stubs still owed (not auto-paid). */
  owedPayoutObligations: { count: number; netCents: number; grossCents: number };
  expiringSubscriptions: ExpiringSubscription[];
  marketplaceCommissionBps: number;
  ticketServiceFeeBps: number;
  marketplaceCommissionNote: string;
};

function parseBps(raw: string): { value: number; configured: boolean } {
  const trimmed = raw.trim();
  const configured = Boolean(trimmed && /^\d+$/.test(trimmed));
  return { value: configured ? Number(trimmed) : 0, configured };
}

function requireBpsInput(label: string, raw: string): string {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) throw new AppError(400, `Enter ${label} as a whole number of basis points`);
  const value = Number(trimmed);
  if (value > 100_000) throw new AppError(400, `${label} is too large`);
  return String(value);
}

/** Admin-only write path for marketplace and ticket fee basis-point settings. */
export function setFinanceFeeSettings(
  user: SessionUser,
  input: { marketplaceCommissionBps: string; ticketServiceFeeBps: string },
): void {
  ensureReady();
  requirePermission(user.id, "admin.access");
  putSetting("marketplace_commission_bps", requireBpsInput("marketplace_commission_bps", input.marketplaceCommissionBps));
  putSetting("ticket_service_fee_bps", requireBpsInput("ticket_service_fee_bps", input.ticketServiceFeeBps));
}

/**
 * Admin-only payment_mode gate. Does not invent provider credentials.
 * `live` requires confirmLive === "LIVE" so sandbox enablement stays deliberate.
 */
export function setPaymentModeSetting(user: SessionUser, mode: string, confirmLive?: string | null): void {
  ensureReady();
  requirePermission(user.id, "admin.access");
  const next = mode.trim().toLowerCase();
  if (next !== "disabled" && next !== "sandbox" && next !== "live") {
    throw new AppError(400, "payment_mode must be disabled, sandbox, or live");
  }
  if (next === "live" && (confirmLive || "").trim() !== "LIVE") {
    throw new AppError(400, "Type LIVE to enable live payment_mode");
  }
  putSetting("payment_mode", next);
}

export type AnalyticsSnapshot = {
  available: boolean;
  last7Days: Array<{ event_name: string; count: number }>;
  last30Days: Array<{ event_name: string; count: number }>;
  pageViews7Days: number;
  pageViews30Days: number;
};

export function financeSnapshot(user: SessionUser): FinanceSnapshot {
  ensureReady();
  requirePermission(user.id, "admin.access");

  const verifiedPayments = revenueLines();

  const refundRequested = tableExists("refunds")
    ? get<{ count: number; cents: number }>(
        `SELECT COUNT(*) as count, COALESCE(SUM(amount_cents), 0) as cents
         FROM refunds WHERE status = 'requested'`,
      )
    : { count: 0, cents: 0 };
  const refundProcessed = tableExists("refunds")
    ? get<{ count: number; cents: number }>(
        `SELECT COUNT(*) as count, COALESCE(SUM(amount_cents), 0) as cents
         FROM refunds WHERE status IN ('processed', 'processed_offline')`,
      )
    : { count: 0, cents: 0 };

  const subscriptionsByAudienceStatus = tableExists("business_subscriptions")
    ? all<{ audience: string; status: string; count: number }>(
        `SELECT COALESCE(p.audience, 'business') as audience, s.status, COUNT(*) as count
         FROM business_subscriptions s
         JOIN commercial_plans p ON p.code = s.plan_code
         GROUP BY COALESCE(p.audience, 'business'), s.status
         ORDER BY audience, status`,
      )
    : [];

  const subscriptionsByPlan = tableExists("business_subscriptions")
    ? all<{ plan_code: string; name: string; audience: string; status: string; count: number }>(
        `SELECT s.plan_code, p.name, COALESCE(p.audience, 'business') as audience, s.status, COUNT(*) as count
         FROM business_subscriptions s
         JOIN commercial_plans p ON p.code = s.plan_code
         WHERE s.status IN ('active', 'unpaid', 'preview')
         GROUP BY s.plan_code, p.name, COALESCE(p.audience, 'business'), s.status
         ORDER BY audience, p.name, s.status`,
      )
    : [];

  const unpaidOrders = tableExists("marketplace_orders")
    ? countSql("SELECT COUNT(*) as c FROM marketplace_orders WHERE payment_status = 'unpaid'")
    : 0;
  const unpaidTicketOrders = tableExists("ticket_orders")
    ? countSql("SELECT COUNT(*) as c FROM ticket_orders WHERE payment_status = 'unpaid'")
    : 0;

  const abandonedOrderCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const ticketHoldCutoff = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const abandonedTicketHolds = tableExists("ticket_orders")
    ? countSql(
        `SELECT COUNT(*) as c FROM ticket_orders
         WHERE payment_status = 'expired'
            OR (payment_status = 'unpaid' AND created_at < ?)`,
        ticketHoldCutoff,
      )
    : 0;
  const abandonedOrders = tableExists("marketplace_orders")
    ? countSql(
        "SELECT COUNT(*) as c FROM marketplace_orders WHERE payment_status = 'unpaid' AND created_at < ?",
        abandonedOrderCutoff,
      )
    : 0;
  const expiringSubscriptions = tableExists("business_subscriptions") ? listExpiringSubscriptions(7) : [];

  const marketplace = parseBps(setting("marketplace_commission_bps", ""));
  const ticketFee = parseBps(setting("ticket_service_fee_bps", ""));

  const owedPayout = tableExists("payout_obligations")
    ? get<{ count: number; netCents: number; grossCents: number }>(
        `SELECT COUNT(*) as count,
                COALESCE(SUM(net_cents), 0) as netCents,
                COALESCE(SUM(gross_cents), 0) as grossCents
         FROM payout_obligations WHERE status = 'owed'`,
      )
    : { count: 0, netCents: 0, grossCents: 0 };

  return {
    verifiedPayments,
    refunds: {
      requested: { count: Number(refundRequested?.count ?? 0), cents: Number(refundRequested?.cents ?? 0) },
      processed: { count: Number(refundProcessed?.count ?? 0), cents: Number(refundProcessed?.cents ?? 0) },
    },
    subscriptionsByAudienceStatus,
    subscriptionsByPlan,
    unpaidOrders,
    unpaidTicketOrders,
    abandonedTicketHolds,
    abandonedOrders,
    owedPayoutObligations: {
      count: Number(owedPayout?.count ?? 0),
      netCents: Number(owedPayout?.netCents ?? 0),
      grossCents: Number(owedPayout?.grossCents ?? 0),
    },
    expiringSubscriptions,
    marketplaceCommissionBps: marketplace.value,
    ticketServiceFeeBps: ticketFee.value,
    marketplaceCommissionNote:
      "Platform fees appear as owed payout obligations after verified payment. Marking paid_offline is a manual admin step — nothing auto-pays sellers.",
  };
}

/**
 * Platform-wide analytics for administrators with admin.access.
 * Department desks must use departmentAnalyticsSnapshot() — this never scopes by desk.
 */
export function analyticsSnapshot(user: SessionUser): AnalyticsSnapshot {
  ensureReady();
  requirePermission(user.id, "admin.access");

  if (!tableExists("analytics_events")) {
    return { available: false, last7Days: [], last30Days: [], pageViews7Days: 0, pageViews30Days: 0 };
  }

  const stamp = Date.now();
  const since7 = new Date(stamp - 7 * 24 * 60 * 60 * 1000).toISOString();
  const since30 = new Date(stamp - 30 * 24 * 60 * 60 * 1000).toISOString();

  const last7Days = all<{ event_name: string; count: number }>(
    `SELECT event_name, COUNT(*) as count FROM analytics_events
     WHERE created_at >= ? GROUP BY event_name ORDER BY count DESC, event_name`,
    since7,
  );
  const last30Days = all<{ event_name: string; count: number }>(
    `SELECT event_name, COUNT(*) as count FROM analytics_events
     WHERE created_at >= ? GROUP BY event_name ORDER BY count DESC, event_name`,
    since30,
  );

  const pageViewPattern = "%page_view%";
  const pageViews7Days = countSql(
    `SELECT COUNT(*) as c FROM analytics_events
     WHERE created_at >= ? AND (event_name = 'page_view' OR event_name LIKE ?)`,
    since7,
    pageViewPattern,
  );
  const pageViews30Days = countSql(
    `SELECT COUNT(*) as c FROM analytics_events
     WHERE created_at >= ? AND (event_name = 'page_view' OR event_name LIKE ?)`,
    since30,
    pageViewPattern,
  );

  return { available: true, last7Days, last30Days, pageViews7Days, pageViews30Days };
}

/** Shared gate for checkout CTAs and the server action — never invents success. */
export function assertPaystackCheckoutEnabled(): { provider: string; reason: string } {
  ensureReady();
  const status = paymentProviderStatus();
  if (!status.enabled) throw new AppError(503, status.reason);
  return { provider: status.provider, reason: status.reason };
}

export async function confirmPaystackReturn(reference?: string | null): Promise<{
  ok: boolean;
  status?: string;
  message: string;
  markedPaidByReturnPage: false;
}> {
  ensureReady();
  if (!reference?.trim()) {
    return {
      ok: false,
      markedPaidByReturnPage: false,
      message:
        "No payment reference was returned. Payment is only confirmed after the provider verifies the charge — this page does not mark anything paid by itself.",
    };
  }
  const provider = paymentProviderStatus();
  if (!provider.enabled) {
    return { ok: false, markedPaidByReturnPage: false, message: `Verification skipped: ${provider.reason}` };
  }
  try {
    const { verifyPaystackTransaction } = await import("./payments");
    const result = await verifyPaystackTransaction(reference.trim());
    return {
      ok: true,
      status: result.status,
      markedPaidByReturnPage: false,
      message:
        result.status === "duplicate"
          ? "Provider already verified this payment earlier. This page did not invent a new paid state."
          : "Provider verification succeeded. The order or subscription is updated only through that verified path.",
    };
  } catch (error) {
    const message = error instanceof AppError || error instanceof Error ? error.message : "Verification failed";
    return {
      ok: false,
      markedPaidByReturnPage: false,
      message: `Provider verification did not confirm payment: ${message}`,
    };
  }
}
