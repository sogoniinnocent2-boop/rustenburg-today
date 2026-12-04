import type { SessionUser } from "./auth";
import { assertActive } from "./auth";
import { notify } from "./alerts";
import { all, get, newId, run } from "./db";
import { AppError } from "./errors";
import { ensureReady } from "./init";
import { hasPermission, requirePermission } from "./permissions";
import { effectivePaymentMode } from "./payments";
import { audit, rateLimit, setting } from "./store";

export const QUOTE_CATEGORIES = ["plumbing", "photography", "building", "moving", "mechanic", "catering"] as const;

export type PlanAudience = "personal" | "business" | "school";

export type Plan = {
  code: string;
  name: string;
  rank: number;
  price_cents: number;
  summary: string;
  audience: PlanAudience;
  annual_price_cents: number | null;
  entitlements_json: string;
  billing_interval: string;
};

const PLAN_SELECT =
  "code, name, rank, price_cents, summary, COALESCE(audience, 'business') as audience, annual_price_cents, COALESCE(entitlements_json, '{}') as entitlements_json, COALESCE(billing_interval, 'monthly') as billing_interval";

function parseEntitlements(raw: string | null | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    const value = JSON.parse(raw) as unknown;
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function listPlans(audience?: PlanAudience | "all"): Plan[] {
  ensureReady();
  if (!audience || audience === "all") {
    return all<Plan>(`SELECT ${PLAN_SELECT} FROM commercial_plans WHERE active = 1 ORDER BY audience, rank`);
  }
  return all<Plan>(`SELECT ${PLAN_SELECT} FROM commercial_plans WHERE active = 1 AND audience = ? ORDER BY rank`, audience);
}

export function activePlan(userId: string): Plan | null {
  ensureReady();
  return (
    get<Plan>(
      `SELECT p.code, p.name, p.rank, p.price_cents, p.summary,
              COALESCE(p.audience, 'business') as audience, p.annual_price_cents,
              COALESCE(p.entitlements_json, '{}') as entitlements_json,
              COALESCE(p.billing_interval, 'monthly') as billing_interval
       FROM business_subscriptions s JOIN commercial_plans p ON p.code = s.plan_code
       WHERE s.user_id = ? AND s.status IN ('active', 'preview') ORDER BY p.rank DESC LIMIT 1`,
      userId,
    ) || null
  );
}

export function hasEntitlement(userId: string, key: string): boolean {
  ensureReady();
  const plan = activePlan(userId);
  if (!plan) return false;
  const flags = parseEntitlements(plan.entitlements_json);
  const value = flags[key];
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value > 0;
  return Boolean(value);
}

/** Family plan shared-slot cap from entitlements (max active household members including the owner). */
export function familySlotLimit(userId: string): number {
  ensureReady();
  const plan = activePlan(userId);
  if (!plan) return 0;
  const slots = parseEntitlements(plan.entitlements_json).family_slots;
  if (typeof slots === "number" && Number.isFinite(slots) && slots >= 0) return Math.floor(slots);
  if (typeof slots === "string" && /^\d+$/.test(slots)) return Number(slots);
  return 0;
}

export type BillingInterval = "monthly" | "annual";

/** Annual charge: plan.annual_price_cents when set; otherwise monthly*10 for paid plans (2 months free). */
export function resolveSubscriptionAmount(plan: Plan, interval: BillingInterval): number {
  if (interval === "annual") {
    if (plan.annual_price_cents != null && Number.isInteger(plan.annual_price_cents) && plan.annual_price_cents >= 0) {
      return plan.annual_price_cents;
    }
    if (plan.price_cents > 0) return plan.price_cents * 10;
    return 0;
  }
  return plan.price_cents;
}

export function subscribe(
  user: SessionUser,
  code: string,
  interval: BillingInterval = "monthly",
): { id: string; status: string; amountCents: number; billingInterval: BillingInterval } {
  ensureReady();
  assertActive(user);
  const billingInterval: BillingInterval = interval === "annual" ? "annual" : "monthly";
  const plan = get<Plan>(`SELECT ${PLAN_SELECT} FROM commercial_plans WHERE code = ? AND active = 1`, code);
  if (!plan) throw new AppError(404, "Plan not found");
  if (user.isMinor && plan.audience === "business") {
    throw new AppError(403, "Business plans are not available on accounts under 18");
  }
  const closedCheckout = (plan.code === "enterprise" || plan.code === "school_network") && plan.price_cents <= 0;
  if (closedCheckout) {
    throw new AppError(400, "Custom-priced plan checkout stays closed until an administrator sets a price");
  }
  const current = activePlan(user.id);
  if (current && current.code !== plan.code) throw new AppError(409, "Cancel the current plan before choosing another");
  if (current && current.code === plan.code) throw new AppError(409, "That plan is already active");
  const amountCents = resolveSubscriptionAmount(plan, billingInterval);
  const id = newId();
  const stamp = new Date().toISOString();
  const paymentsOpen = effectivePaymentMode() !== "disabled";
  const status = amountCents === 0 ? "active" : paymentsOpen ? "unpaid" : "preview";
  run(
    "INSERT INTO business_subscriptions (id, user_id, plan_code, amount_cents, status, created_at, paid_at, billing_interval) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    id,
    user.id,
    plan.code,
    amountCents,
    status,
    stamp,
    status === "active" ? stamp : null,
    billingInterval,
  );
  audit(user.id, "plan.subscribe", "subscription", id, {
    plan: plan.code,
    cents: amountCents,
    audience: plan.audience,
    interval: billingInterval,
  });
  return { id, status, amountCents, billingInterval };
}

export function cancelPlan(user: SessionUser): void {
  ensureReady();
  assertActive(user);
  const changed = run("UPDATE business_subscriptions SET status = 'cancelled', cancelled_at = ? WHERE user_id = ? AND status IN ('active', 'unpaid', 'preview')", new Date().toISOString(), user.id);
  if (!changed) throw new AppError(404, "No plan to cancel");
  audit(user.id, "plan.cancel", "user", user.id);
}

export type ExpiringSubscription = {
  id: string;
  user_id: string;
  plan_code: string;
  period_end: string;
  billing_interval: string | null;
  amount_cents: number;
  status: string;
};

/** Mark active subscriptions whose period_end has passed as expired (never deletes rows). */
export function expireDueSubscriptions(now = Date.now()): number {
  ensureReady();
  const stamp = new Date(now).toISOString();
  const due = all<{ id: string; user_id: string; plan_code: string }>(
    `SELECT id, user_id, plan_code FROM business_subscriptions
     WHERE status = 'active' AND period_end IS NOT NULL AND period_end < ?`,
    stamp,
  );
  let expired = 0;
  for (const row of due) {
    const changed = run("UPDATE business_subscriptions SET status = 'expired' WHERE id = ? AND status = 'active'", row.id);
    if (!changed) continue;
    expired += 1;
    notify(
      row.user_id,
      "subscription",
      "Subscription expired",
      `Your ${row.plan_code} plan period ended. Renew from Plans — no charge is taken automatically.`,
      "/plans",
    );
  }
  return expired;
}

/** Active subscriptions with period_end falling within the next withinDays (inclusive of now). */
export function listExpiringSubscriptions(withinDays: number): ExpiringSubscription[] {
  ensureReady();
  const days = Math.max(0, Math.floor(withinDays));
  const now = Date.now();
  const stamp = new Date(now).toISOString();
  const until = new Date(now + days * 24 * 60 * 60 * 1000).toISOString();
  return all<ExpiringSubscription>(
    `SELECT id, user_id, plan_code, period_end, billing_interval, amount_cents, status
     FROM business_subscriptions
     WHERE status = 'active' AND period_end IS NOT NULL AND period_end >= ? AND period_end <= ?
     ORDER BY period_end ASC`,
    stamp,
    until,
  );
}

/** Notify once when an active subscription period_end falls within withinDays. Tracks via renewal_notified_at. */
export function remindExpiringSubscriptions(withinDays = 7, now = Date.now()): number {
  ensureReady();
  const days = Math.max(1, Math.floor(withinDays));
  const stamp = new Date(now).toISOString();
  const until = new Date(now + days * 24 * 60 * 60 * 1000).toISOString();
  const due = all<{ id: string; user_id: string; plan_code: string; period_end: string }>(
    `SELECT id, user_id, plan_code, period_end FROM business_subscriptions
     WHERE status = 'active' AND period_end IS NOT NULL AND period_end >= ? AND period_end <= ?
       AND renewal_notified_at IS NULL`,
    stamp,
    until,
  );
  let reminded = 0;
  for (const row of due) {
    const changed = run(
      "UPDATE business_subscriptions SET renewal_notified_at = ? WHERE id = ? AND status = 'active' AND renewal_notified_at IS NULL",
      stamp,
      row.id,
    );
    if (!changed) continue;
    reminded += 1;
    notify(
      row.user_id,
      "subscription",
      "Subscription renewing soon",
      `Your ${row.plan_code} plan ends on ${row.period_end.slice(0, 10)}. Renew from Plans — no charge is taken automatically.`,
      "/plans",
    );
  }
  return reminded;
}

export function setPlanPrice(user: SessionUser, code: string, priceCents: number): void {
  ensureReady();
  assertActive(user);
  requirePermission(user.id, "admin.access");
  if (!Number.isInteger(priceCents) || priceCents < 0 || priceCents > 100_000_000) throw new AppError(400, "Enter a price in cents");
  const changed = run("UPDATE commercial_plans SET price_cents = ? WHERE code = ?", priceCents, code);
  if (!changed) throw new AppError(404, "Plan not found");
  audit(user.id, "plan.price", "plan", code, { cents: priceCents });
}

export function upsertPlan(
  user: SessionUser,
  input: {
    code: string;
    name: string;
    rank: number;
    priceCents: number;
    summary: string;
    audience?: PlanAudience;
    annualPriceCents?: number | null;
    entitlements?: Record<string, unknown>;
    billingInterval?: string;
    active?: boolean;
  },
): void {
  ensureReady();
  assertActive(user);
  requirePermission(user.id, "admin.access");
  const code = input.code.trim().toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 64);
  if (code.length < 2) throw new AppError(400, "Enter a plan code");
  if (input.name.trim().length < 2) throw new AppError(400, "Enter a plan name");
  if (!Number.isInteger(input.rank) || input.rank < 0 || input.rank > 100) throw new AppError(400, "Enter a rank");
  if (!Number.isInteger(input.priceCents) || input.priceCents < 0 || input.priceCents > 100_000_000) throw new AppError(400, "Enter a price in cents");
  const audience: PlanAudience = input.audience === "personal" || input.audience === "school" ? input.audience : "business";
  const entitlementsJson = JSON.stringify(input.entitlements || {});
  const billingInterval = (input.billingInterval || "monthly").trim().slice(0, 32) || "monthly";
  const annual =
    input.annualPriceCents === undefined || input.annualPriceCents === null
      ? null
      : Number.isInteger(input.annualPriceCents) && input.annualPriceCents >= 0
        ? input.annualPriceCents
        : (() => {
            throw new AppError(400, "Enter an annual price in cents");
          })();
  const active = input.active === false ? 0 : 1;
  const existing = get("SELECT code FROM commercial_plans WHERE code = ?", code);
  if (existing) {
    run(
      `UPDATE commercial_plans
       SET name = ?, rank = ?, price_cents = ?, summary = ?, audience = ?, annual_price_cents = ?, entitlements_json = ?, billing_interval = ?, active = ?
       WHERE code = ?`,
      input.name.trim().slice(0, 120),
      input.rank,
      input.priceCents,
      input.summary.trim().slice(0, 2000),
      audience,
      annual,
      entitlementsJson,
      billingInterval,
      active,
      code,
    );
  } else {
    run(
      `INSERT INTO commercial_plans
        (code, name, rank, price_cents, summary, active, audience, annual_price_cents, entitlements_json, billing_interval)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      code,
      input.name.trim().slice(0, 120),
      input.rank,
      input.priceCents,
      input.summary.trim().slice(0, 2000),
      active,
      audience,
      annual,
      entitlementsJson,
      billingInterval,
    );
  }
  audit(user.id, "plan.upsert", "plan", code, { audience, cents: input.priceCents });
}

export function setPlanEntitlements(user: SessionUser, code: string, entitlements: Record<string, unknown>): void {
  ensureReady();
  assertActive(user);
  requirePermission(user.id, "admin.access");
  const json = JSON.stringify(entitlements || {});
  const changed = run("UPDATE commercial_plans SET entitlements_json = ? WHERE code = ?", json, code);
  if (!changed) throw new AppError(404, "Plan not found");
  audit(user.id, "plan.entitlements", "plan", code, entitlements);
}

function rankOf(userId: string): number {
  return activePlan(userId)?.rank ?? -1;
}

export function requestOpenQuote(user: SessionUser, category: string, message: string): string {
  ensureReady();
  assertActive(user);
  if (user.isMinor) throw new AppError(403, "Quote requests are not available on accounts under 18");
  if (!QUOTE_CATEGORIES.includes(category as (typeof QUOTE_CATEGORIES)[number])) throw new AppError(400, "Choose a category");
  if (message.trim().length < 12) throw new AppError(400, "Describe the work");
  const id = newId();
  run("INSERT INTO open_quotes (id, requester_id, category, message, status, created_at) VALUES (?, ?, ?, ?, 'open', ?)", id, user.id, category, message.trim().slice(0, 2000), new Date().toISOString());
  return id;
}

export function listOpenQuotes(user: SessionUser): Array<Record<string, unknown>> {
  ensureReady();
  assertActive(user);
  if (!hasEntitlement(user.id, "quotes") && rankOf(user.id) < 1) {
    throw new AppError(403, "An active Starter plan or above is required to read quote requests");
  }
  return all("SELECT id, category, message, created_at FROM open_quotes WHERE status = 'open' ORDER BY created_at DESC LIMIT 50");
}

export function respondToQuote(user: SessionUser, quoteId: string, businessId: string, message: string): void {
  ensureReady();
  assertActive(user);
  if (!hasEntitlement(user.id, "quotes") && rankOf(user.id) < 1) {
    throw new AppError(403, "An active Starter plan or above is required to respond");
  }
  if (message.trim().length < 8) throw new AppError(400, "Write the quotation");
  const business = get("SELECT id FROM businesses WHERE id = ? AND owner_id = ? AND deleted_at IS NULL", businessId, user.id);
  if (!business) throw new AppError(403, "Choose one of your businesses");
  if (!get("SELECT id FROM open_quotes WHERE id = ? AND status = 'open'", quoteId)) throw new AppError(404, "Quote request not found");
  run("INSERT INTO quote_offers (id, quote_id, business_id, owner_id, message, created_at) VALUES (?, ?, ?, ?, ?, ?)", newId(), quoteId, businessId, user.id, message.trim().slice(0, 2000), new Date().toISOString());
  audit(user.id, "quote.respond", "open_quote", quoteId);
}

export function myQuotes(userId: string): Array<Record<string, unknown>> {
  ensureReady();
  return all(
    `SELECT q.id, q.category, q.message, q.status, b.name as business, o.message as offer
     FROM open_quotes q
     LEFT JOIN quote_offers o ON o.quote_id = q.id
     LEFT JOIN businesses b ON b.id = o.business_id
     WHERE q.requester_id = ? ORDER BY q.created_at DESC`,
    userId,
  );
}

export function featureDeal(user: SessionUser, dealId: string): void {
  ensureReady();
  assertActive(user);
  if (rankOf(user.id) < 2 && !hasEntitlement(user.id, "feature_deal")) {
    throw new AppError(403, "An active Growth plan or above is required to feature a deal");
  }
  const changed = run("UPDATE deals SET featured = 1, updated_at = ? WHERE id = ? AND owner_id = ? AND deleted_at IS NULL", new Date().toISOString(), dealId, user.id);
  if (!changed) throw new AppError(404, "Deal not found");
  audit(user.id, "deal.feature", "deal", dealId);
}

export function setPropertyFeatured(user: SessionUser, propertyId: string, featured: boolean): void {
  ensureReady();
  assertActive(user);
  const property = get<{ owner_id: string }>("SELECT owner_id FROM properties WHERE id = ? AND deleted_at IS NULL", propertyId);
  if (!property) throw new AppError(404, "Property not found");
  if (property.owner_id !== user.id) throw new AppError(403, "Only the owner can feature this listing");
  const plan = activePlan(user.id);
  const businessRankOk = Boolean(plan && plan.audience === "business" && plan.rank >= 2);
  const allowed =
    hasPermission(user.id, "admin.access") || hasEntitlement(user.id, "feature_property") || businessRankOk;
  if (!allowed) {
    throw new AppError(403, "An active Growth business plan, feature_property entitlement, or admin access is required to feature a property");
  }
  const changed = run(
    "UPDATE properties SET featured = ?, updated_at = ? WHERE id = ? AND owner_id = ? AND deleted_at IS NULL",
    featured ? 1 : 0,
    new Date().toISOString(),
    propertyId,
    user.id,
  );
  if (!changed) throw new AppError(404, "Property not found");
  audit(user.id, featured ? "property.feature" : "property.unfeature", "property", propertyId, { featured });
}

export const PRACTICE_TRACKS = ["k53", "language", "trivia", "sequence", "spelling"] as const;
export type PracticeTrack = (typeof PRACTICE_TRACKS)[number];

export function practiceSet(track: PracticeTrack): Array<{ id: string; prompt: string; options: string[]; note: string }> {
  ensureReady();
  return all<{ id: string; prompt: string; options_json: string; note: string }>("SELECT id, prompt, options_json, note FROM practice_questions WHERE track = ? ORDER BY position", track).map((row) => ({
    id: row.id,
    prompt: row.prompt,
    options: JSON.parse(row.options_json) as string[],
    note: row.note,
  }));
}

export function markPractice(user: SessionUser, track: PracticeTrack, answers: number[]): { correct: number; total: number } {
  ensureReady();
  assertActive(user);
  const questions = all<{ correct_index: number }>("SELECT correct_index FROM practice_questions WHERE track = ? ORDER BY position", track);
  if (!questions.length) throw new AppError(404, "No practice questions are on file");
  const correct = questions.filter((question, index) => answers[index] === question.correct_index).length;
  run("INSERT INTO practice_attempts (id, user_id, track, correct, total, created_at) VALUES (?, ?, ?, ?, ?, ?)", newId(), user.id, track, correct, questions.length, new Date().toISOString());
  return { correct, total: questions.length };
}

export function recordFocus(user: SessionUser, minutes: number): void {
  ensureReady();
  assertActive(user);
  if (minutes !== 25 && minutes !== 5) throw new AppError(400, "Record a finished 25-minute or 5-minute session");
  rateLimit(`focus:${user.id}`, 12, 60 * 60 * 1000);
  run("INSERT INTO focus_sessions (id, user_id, minutes, created_at) VALUES (?, ?, ?, ?)", newId(), user.id, minutes, new Date().toISOString());
}

export function focusStats(userId: string): { sessions: number; minutes: number } {
  ensureReady();
  const row = get<{ sessions: number; minutes: number }>("SELECT COUNT(*) as sessions, COALESCE(SUM(minutes), 0) as minutes FROM focus_sessions WHERE user_id = ?", userId);
  return { sessions: row?.sessions ?? 0, minutes: row?.minutes ?? 0 };
}

export function recordMemoryRound(user: SessionUser, moves: number, seconds: number): void {
  ensureReady();
  assertActive(user);
  if (!Number.isInteger(moves) || moves < 6 || moves > 80) throw new AppError(400, "A finished round needs its move count");
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 3600) throw new AppError(400, "A finished round needs its time");
  rateLimit(`game:${user.id}`, 30, 60 * 60 * 1000);
  run("INSERT INTO game_rounds (id, user_id, game, moves, seconds, created_at) VALUES (?, ?, 'memory', ?, ?, ?)", newId(), user.id, moves, seconds, new Date().toISOString());
}

export function memoryBoard(): Array<{ moves: number; seconds: number; name: string }> {
  ensureReady();
  return all("SELECT g.moves, g.seconds, p.display_name as name FROM game_rounds g JOIN profiles p ON p.user_id = g.user_id WHERE g.game = 'memory' ORDER BY g.moves, g.seconds LIMIT 10");
}

export function revenueLines(): Array<{ reference_type: string; payments: number; cents: number }> {
  ensureReady();
  return all("SELECT reference_type, COUNT(*) as payments, COALESCE(SUM(amount_cents), 0) as cents FROM payments WHERE status = 'verified' GROUP BY reference_type ORDER BY reference_type");
}
