import { get } from "./db";
import { ensureReady } from "./init";
import { backupPlatformStatus } from "./backup";

function count(sql: string, ...params: unknown[]): number {
  return Number(get<{ count: number }>(sql, ...params)?.count ?? 0);
}

function sumCents(sql: string, ...params: unknown[]): number {
  return Number(get<{ sum: number }>(sql, ...params)?.sum ?? 0);
}

/**
 * Live SQLite aggregates for the admin dashboard.
 * Zeros mean empty tables — never invents marketing stats.
 */
export function adminOverviewAggregates() {
  ensureReady();
  const totals = {
    users: count("SELECT COUNT(*) as count FROM users WHERE status = 'active'"),
    articles: count("SELECT COUNT(*) as count FROM articles WHERE status = 'published' AND deleted_at IS NULL"),
    events: count("SELECT COUNT(*) as count FROM events WHERE status = 'published'"),
    businesses: count("SELECT COUNT(*) as count FROM businesses WHERE status = 'published' AND deleted_at IS NULL"),
    properties: count("SELECT COUNT(*) as count FROM properties WHERE status = 'published' AND deleted_at IS NULL"),
    marketplace: count("SELECT COUNT(*) as count FROM products WHERE listing_status = 'published'"),
    unpaidOrders: count("SELECT COUNT(*) as count FROM marketplace_orders WHERE payment_status = 'unpaid'"),
    paidTicketOrders: count("SELECT COUNT(*) as count FROM ticket_orders WHERE payment_status = 'paid'"),
    pageViews: count(
      "SELECT COUNT(*) as count FROM analytics_events WHERE event_name = 'page_view' OR event_name LIKE '%page_view%'",
    ),
    pendingArticles: count("SELECT COUNT(*) as count FROM articles WHERE status = 'in_review'"),
    posts: count("SELECT COUNT(*) as count FROM community_posts WHERE status = 'published' AND deleted_at IS NULL"),
    reports: count("SELECT COUNT(*) as count FROM content_reports WHERE status = 'open'"),
    jobs: count("SELECT COUNT(*) as count FROM jobs WHERE status = 'published'"),
    paidMarketplaceOrders: count("SELECT COUNT(*) as count FROM marketplace_orders WHERE payment_status = 'paid'"),
  };

  const money = {
    verifiedCents: sumCents("SELECT COALESCE(SUM(amount_cents), 0) as sum FROM payments WHERE status = 'verified'"),
    verifiedCount: count("SELECT COUNT(*) as count FROM payments WHERE status = 'verified'"),
    pendingCents: sumCents("SELECT COALESCE(SUM(amount_cents), 0) as sum FROM payments WHERE status = 'pending'"),
    pendingCount: count("SELECT COUNT(*) as count FROM payments WHERE status = 'pending'"),
  };

  return {
    totals,
    money,
    backup: backupPlatformStatus(),
  };
}
