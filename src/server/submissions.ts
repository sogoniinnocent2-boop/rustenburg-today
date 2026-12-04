import { all, get } from "./db";
import { ensureReady } from "./init";
import { hasPermission } from "./permissions";

/** Contributor-facing lifecycle labels — mapped from stored row statuses. */
export type SubmissionLifecycle =
  | "DRAFT"
  | "SUBMITTED"
  | "UNDER_REVIEW"
  | "NEEDS_CHANGES"
  | "APPROVED"
  | "PUBLISHED"
  | "REJECTED"
  | "WITHDRAWN"
  | "ARCHIVED";

export type SubmissionKind =
  | "article"
  | "community"
  | "event"
  | "job"
  | "business"
  | "product"
  | "property"
  | "notice"
  | "deal"
  | "module"
  | "claim"
  | "campaign"
  | "course"
  | "creator";

export type TrackedSubmission = {
  id: string;
  kind: SubmissionKind;
  title: string;
  statusRaw: string;
  lifecycle: SubmissionLifecycle;
  href: string | null;
  publicHref: string | null;
  updatedAt: string;
  note: string | null;
};

export type SubmissionCentreItem = {
  key: string;
  title: string;
  summary: string;
  href: string;
  permission?: string;
  roleHint?: string;
};

/** Maps stored status strings onto the shared contributor lifecycle. */
export function mapLifecycle(kind: SubmissionKind, statusRaw: string, extra?: { verification?: string | null }): SubmissionLifecycle {
  const status = (statusRaw || "").toLowerCase();
  if (kind === "claim") {
    if (status === "approved") return "APPROVED";
    if (status === "rejected") return "REJECTED";
    if (status === "under_review") return "UNDER_REVIEW";
    return "SUBMITTED";
  }
  if (status === "draft") return "DRAFT";
  if (status === "needs_changes" || status === "changes_requested") return "NEEDS_CHANGES";
  if (status === "rejected" || status === "declined" || status === "removed") return "REJECTED";
  if (status === "withdrawn") return "WITHDRAWN";
  if (status === "archived" || status === "expired" || status === "unpublished") return "ARCHIVED";
  if (status === "published" || status === "live") return "PUBLISHED";
  if (status === "approved" || status === "verified") return "APPROVED";
  if (status === "in_review" || status === "under_review") return "UNDER_REVIEW";
  if (status === "pending" || status === "submitted") {
    if (kind === "business" && extra?.verification === "verified") return "APPROVED";
    return "SUBMITTED";
  }
  return "SUBMITTED";
}

export const SUBMISSION_CENTRE: SubmissionCentreItem[] = [
  { key: "news", title: "Local news tip or story", summary: "Headline, body, category, location and supporting images for editorial review.", href: "/news/new", permission: "articles.create", roleHint: "journalist or editor" },
  { key: "community", title: "Community story or tip", summary: "Updates, discussions, tips and safety reports for the community desk.", href: "/community/new", permission: "community.post" },
  { key: "events", title: "Event", summary: "Event name, venue, date, organiser details and entry information.", href: "/events/new", permission: "events.create", roleHint: "event_organiser" },
  { key: "business", title: "Business listing", summary: "Register a local business for directory review and verification.", href: "/business/new", permission: "business.create", roleHint: "business_owner" },
  { key: "deals", title: "Business offer or promotion", summary: "Time-limited deals published under an approved business.", href: "/deals/new", permission: "business.create", roleHint: "business_owner" },
  { key: "jobs", title: "Job opportunity", summary: "Vacancy title, employer, requirements, closing date and application method.", href: "/jobs/new", permission: "jobs.create", roleHint: "employer" },
  { key: "property", title: "Property listing", summary: "Sale or rental details, photographs and agent or owner contact.", href: "/property/new", permission: "directory.create", roleHint: "landlord or property_agent" },
  { key: "marketplace", title: "Marketplace product or service", summary: "Title, price, condition, photographs and seller details.", href: "/marketplace/new", permission: "marketplace.sell", roleHint: "seller" },
  { key: "notices", title: "Public notice", summary: "Community or organisational notices for public information.", href: "/notices/new", permission: "notices.create" },
  { key: "youth", title: "Education or training opportunity", summary: "Bursaries, learnerships and youth programmes.", href: "/youth/new", permission: "directory.create", roleHint: "service_provider" },
  { key: "tourism", title: "Tourism or attraction", summary: "Local attractions, experiences and visitor information.", href: "/tourism/new", permission: "directory.create", roleHint: "accommodation_provider or service_provider" },
  { key: "services", title: "Local service provider", summary: "Plumbers, electricians, cleaners and other verified local services.", href: "/services/new", permission: "directory.create", roleHint: "service_provider" },
  { key: "talent", title: "Local talent or creator", summary: "Artists, musicians, photographers and cultural profiles.", href: "/talent/new", permission: "talent.create", roleHint: "creator" },
  { key: "creators", title: "Creator post", summary: "Portfolio notes and creator desk submissions.", href: "/creators/new", permission: "media.create", roleHint: "creator" },
  { key: "support", title: "Community project or charity", summary: "Volunteer drives, charity campaigns and local development projects.", href: "/support/new", permission: "campaigns.create" },
  { key: "advertising", title: "Advertisement campaign", summary: "Paid placements stay unpaid until Paystack is configured and verified.", href: "/advertising/new", permission: "advertising.create", roleHint: "advertiser or business_owner" },
];

export function listMySubmissions(userId: string): TrackedSubmission[] {
  ensureReady();
  const rows: TrackedSubmission[] = [];

  for (const row of all<{ id: string; title: string; slug: string; status: string; updated_at: string }>(
    `SELECT a.id, COALESCE(t.title, a.slug) as title, a.slug, a.status, a.updated_at
     FROM articles a
     LEFT JOIN article_translations t ON t.article_id = a.id AND t.language_code = 'en'
     WHERE a.author_id = ? AND a.deleted_at IS NULL
     ORDER BY a.updated_at DESC LIMIT 40`,
    userId,
  )) {
    rows.push({
      id: row.id,
      kind: "article",
      title: row.title,
      statusRaw: row.status,
      lifecycle: mapLifecycle("article", row.status),
      href: `/my/submissions`,
      publicHref: row.status === "published" ? `/news/${row.slug}` : null,
      updatedAt: row.updated_at,
      note: null,
    });
  }

  for (const row of all<{ id: string; body: string; status: string; updated_at: string }>(
    "SELECT id, substr(body, 1, 120) as body, status, updated_at FROM community_posts WHERE author_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 40",
    userId,
  )) {
    rows.push({
      id: row.id,
      kind: "community",
      title: row.body || "Community post",
      statusRaw: row.status,
      lifecycle: mapLifecycle("community", row.status),
      href: `/community/${row.id}`,
      publicHref: row.status === "published" ? `/community/${row.id}` : null,
      updatedAt: row.updated_at,
      note: null,
    });
  }

  for (const row of all<{ id: string; title: string; slug: string; status: string; updated_at: string }>(
    "SELECT id, title, slug, status, updated_at FROM events WHERE organiser_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 40",
    userId,
  )) {
    rows.push({
      id: row.id,
      kind: "event",
      title: row.title,
      statusRaw: row.status,
      lifecycle: mapLifecycle("event", row.status),
      href: `/events/${row.slug}`,
      publicHref: row.status === "published" ? `/events/${row.slug}` : null,
      updatedAt: row.updated_at,
      note: null,
    });
  }

  for (const row of all<{ id: string; title: string; status: string; updated_at: string }>(
    "SELECT id, title, status, updated_at FROM jobs WHERE employer_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 40",
    userId,
  )) {
    rows.push({
      id: row.id,
      kind: "job",
      title: row.title,
      statusRaw: row.status,
      lifecycle: mapLifecycle("job", row.status),
      href: `/jobs`,
      publicHref: row.status === "published" ? `/jobs` : null,
      updatedAt: row.updated_at,
      note: null,
    });
  }

  for (const row of all<{ id: string; name: string; slug: string; status: string; verification_status: string; updated_at: string }>(
    "SELECT id, name, slug, status, verification_status, updated_at FROM businesses WHERE owner_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 40",
    userId,
  )) {
    rows.push({
      id: row.id,
      kind: "business",
      title: row.name,
      statusRaw: row.status,
      lifecycle: mapLifecycle("business", row.status, { verification: row.verification_status }),
      href: `/business/${row.slug}`,
      publicHref: row.status === "published" ? `/business/${row.slug}` : null,
      updatedAt: row.updated_at,
      note: row.verification_status,
    });
  }

  for (const row of all<{ id: string; title: string; slug: string; listing_status: string; updated_at: string }>(
    "SELECT id, title, slug, listing_status, updated_at FROM products WHERE seller_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 40",
    userId,
  )) {
    rows.push({
      id: row.id,
      kind: "product",
      title: row.title,
      statusRaw: row.listing_status,
      lifecycle: mapLifecycle("product", row.listing_status),
      href: `/marketplace/${row.slug}`,
      publicHref: row.listing_status === "published" ? `/marketplace/${row.slug}` : null,
      updatedAt: row.updated_at,
      note: null,
    });
  }

  for (const row of all<{ id: string; title: string; status: string; updated_at: string }>(
    "SELECT id, title, status, updated_at FROM properties WHERE owner_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 40",
    userId,
  )) {
    rows.push({
      id: row.id,
      kind: "property",
      title: row.title,
      statusRaw: row.status,
      lifecycle: mapLifecycle("property", row.status),
      href: `/property`,
      publicHref: row.status === "published" ? `/property` : null,
      updatedAt: row.updated_at,
      note: null,
    });
  }

  for (const row of all<{ id: string; title: string; status: string; updated_at: string }>(
    "SELECT id, title, status, updated_at FROM public_notices WHERE author_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 40",
    userId,
  )) {
    rows.push({
      id: row.id,
      kind: "notice",
      title: row.title,
      statusRaw: row.status,
      lifecycle: mapLifecycle("notice", row.status),
      href: `/notices`,
      publicHref: row.status === "published" ? `/notices` : null,
      updatedAt: row.updated_at,
      note: null,
    });
  }

  for (const row of all<{ id: string; title: string; status: string; updated_at: string }>(
    "SELECT id, title, status, updated_at FROM deals WHERE owner_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 40",
    userId,
  )) {
    rows.push({
      id: row.id,
      kind: "deal",
      title: row.title,
      statusRaw: row.status,
      lifecycle: mapLifecycle("deal", row.status),
      href: `/deals`,
      publicHref: row.status === "published" ? `/deals` : null,
      updatedAt: row.updated_at,
      note: null,
    });
  }

  for (const row of all<{ id: string; title: string; status: string; updated_at: string }>(
    "SELECT id, title, status, updated_at FROM courses WHERE instructor_id = ? ORDER BY updated_at DESC LIMIT 20",
    userId,
  )) {
    rows.push({
      id: row.id,
      kind: "course",
      title: row.title,
      statusRaw: row.status,
      lifecycle: mapLifecycle("course", row.status),
      href: `/learn`,
      publicHref: row.status === "published" ? `/learn` : null,
      updatedAt: row.updated_at,
      note: null,
    });
  }

  for (const row of all<{ id: string; title: string; status: string; updated_at: string }>(
    `SELECT cp.id, cp.title, cp.status, cp.updated_at
     FROM creator_posts cp
     JOIN creator_profiles p ON p.id = cp.creator_id
     WHERE p.user_id = ?
     ORDER BY cp.updated_at DESC LIMIT 20`,
    userId,
  )) {
    rows.push({
      id: row.id,
      kind: "creator",
      title: row.title,
      statusRaw: row.status,
      lifecycle: mapLifecycle("creator", row.status),
      href: `/creators`,
      publicHref: row.status === "published" ? `/creators` : null,
      updatedAt: row.updated_at,
      note: null,
    });
  }

  for (const row of all<{ id: string; title: string; approval_status: string; updated_at: string }>(
    "SELECT id, title, approval_status, updated_at FROM advertising_campaigns WHERE advertiser_id = ? ORDER BY updated_at DESC LIMIT 20",
    userId,
  )) {
    rows.push({
      id: row.id,
      kind: "campaign",
      title: row.title,
      statusRaw: row.approval_status,
      lifecycle: mapLifecycle("campaign", row.approval_status === "approved" ? "published" : row.approval_status),
      href: `/account/advertisements`,
      publicHref: null,
      updatedAt: row.updated_at,
      note: null,
    });
  }

  for (const row of all<{ id: string; business_name: string; status: string; review_note: string | null; updated_at: string }>(
    `SELECT c.id, b.name as business_name, c.status, c.review_note, c.updated_at
     FROM business_claims c
     JOIN businesses b ON b.id = c.business_id
     WHERE c.claimant_id = ?
     ORDER BY c.updated_at DESC LIMIT 40`,
    userId,
  )) {
    rows.push({
      id: row.id,
      kind: "claim",
      title: `Claim: ${row.business_name}`,
      statusRaw: row.status,
      lifecycle: mapLifecycle("claim", row.status),
      href: `/my/submissions`,
      publicHref: null,
      updatedAt: row.updated_at,
      note: row.review_note,
    });
  }

  return rows.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

export function pendingSubmissionCounts(): {
  articles: number;
  businesses: number;
  products: number;
  jobs: number;
  events: number;
  claims: number;
  modules: number;
  total: number;
} {
  ensureReady();
  const articles = Number(get<{ c: number }>("SELECT COUNT(*) as c FROM articles WHERE status = 'in_review' AND deleted_at IS NULL")?.c ?? 0);
  const businesses = Number(get<{ c: number }>("SELECT COUNT(*) as c FROM businesses WHERE status = 'pending' AND deleted_at IS NULL")?.c ?? 0);
  const products = Number(get<{ c: number }>("SELECT COUNT(*) as c FROM products WHERE listing_status IN ('pending', 'unpublished') AND deleted_at IS NULL")?.c ?? 0);
  const jobs = Number(get<{ c: number }>("SELECT COUNT(*) as c FROM jobs WHERE status = 'pending' AND deleted_at IS NULL")?.c ?? 0);
  const events = Number(get<{ c: number }>("SELECT COUNT(*) as c FROM events WHERE status = 'pending' AND deleted_at IS NULL")?.c ?? 0);
  const claims = Number(get<{ c: number }>("SELECT COUNT(*) as c FROM business_claims WHERE status = 'submitted'")?.c ?? 0);
  const modules = Number(get<{ c: number }>("SELECT COUNT(*) as c FROM public_notices WHERE status = 'pending' AND deleted_at IS NULL")?.c ?? 0);
  return {
    articles,
    businesses,
    products,
    jobs,
    events,
    claims,
    modules,
    total: articles + businesses + products + jobs + events + claims + modules,
  };
}

export function centreItemsForUser(userId: string | null): Array<SubmissionCentreItem & { allowed: boolean }> {
  return SUBMISSION_CENTRE.map((item) => ({
    ...item,
    allowed: !item.permission || (!!userId && hasPermission(userId, item.permission)),
  }));
}
