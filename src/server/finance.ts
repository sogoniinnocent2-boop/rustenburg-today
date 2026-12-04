import { all, get } from "./db";
import { AppError } from "./errors";
import { ensureReady } from "./init";
import { requirePermission } from "./permissions";
import { revenueLines } from "./commercial";
import { paymentProviderStatus } from "./payments";
import { setting } from "./store";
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
  unpaidOrders: number;
  unpaidTicketOrders: number;
  marketplaceCommissionBps: number;
  marketplaceCommissionNote: string;
};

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

  const unpaidOrders = tableExists("marketplace_orders")
    ? countSql("SELECT COUNT(*) as c FROM marketplace_orders WHERE payment_status = 'unpaid'")
    : 0;
  const unpaidTicketOrders = tableExists("ticket_orders")
    ? countSql("SELECT COUNT(*) as c FROM ticket_orders WHERE payment_status = 'unpaid'")
    : 0;

  const rawBps = setting("marketplace_commission_bps", "").trim();
  const parsed = rawBps && /^\d+$/.test(rawBps) ? Number(rawBps) : 0;
  const configured = Boolean(rawBps && /^\d+$/.test(rawBps));

  return {
    verifiedPayments,
    refunds: {
      requested: { count: Number(refundRequested?.count ?? 0), cents: Number(refundRequested?.cents ?? 0) },
      processed: { count: Number(refundProcessed?.count ?? 0), cents: Number(refundProcessed?.cents ?? 0) },
    },
    subscriptionsByAudienceStatus,
    unpaidOrders,
    unpaidTicketOrders,
    marketplaceCommissionBps: configured ? parsed : 0,
    marketplaceCommissionNote: "not configured as revenue until payouts exist",
  };
}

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
