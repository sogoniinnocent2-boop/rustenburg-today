import { sections } from "@/lib/sections";
import { modules, moduleKeyForSection } from "./city";
import { coverageBySection } from "./departments";
import { get } from "./db";
import { ensureReady } from "./init";
import { getMainEditorialStory } from "./newsedition";
import { pendingSubmissionCounts } from "./submissions";

function count(sql: string, ...params: unknown[]): number {
  return Number(get<{ c: number }>(sql, ...params)?.c ?? 0);
}

export type SectionInventoryRow = {
  slug: string;
  group: string;
  publishedCount: number;
  status: "has_content" | "empty";
  source: string;
};

function modulePublishedCount(section: string): { count: number; source: string } | null {
  const key = moduleKeyForSection(section);
  if (!key) return null;
  const spec = modules.find((item) => item.key === key);
  if (!spec) return null;
  const health = spec.table === "health_providers" ? " AND review_status = 'approved'" : "";
  return {
    count: count(`SELECT COUNT(*) as c FROM ${spec.table} WHERE status = 'published'${health} AND deleted_at IS NULL`),
    source: `${spec.table} (published)`,
  };
}

function sectionPublishedCount(slug: string): { count: number; source: string } {
  const articles = count(
    "SELECT COUNT(*) as c FROM articles WHERE status = 'published' AND deleted_at IS NULL AND is_demo = 0 AND department_slug = ?",
    slug,
  );

  if (slug === "news") {
    const total = count(
      "SELECT COUNT(*) as c FROM articles WHERE status = 'published' AND deleted_at IS NULL AND is_demo = 0",
    );
    return { count: total, source: "articles (published, non-demo)" };
  }
  if (slug === "community") {
    const posts = count("SELECT COUNT(*) as c FROM community_posts WHERE status = 'published' AND deleted_at IS NULL");
    return { count: posts + articles, source: "community_posts + department articles" };
  }
  if (slug === "marketplace") {
    const products = count("SELECT COUNT(*) as c FROM products WHERE listing_status = 'published'");
    return { count: products + articles, source: "products (published listings) + department articles" };
  }
  if (slug === "jobs") {
    const jobs = count("SELECT COUNT(*) as c FROM jobs WHERE status = 'published'");
    return { count: jobs + articles, source: "jobs (published) + department articles" };
  }
  if (slug === "events") {
    const events = count("SELECT COUNT(*) as c FROM events WHERE status = 'published'");
    return { count: events + articles, source: "events (published) + department articles" };
  }
  if (slug === "business") {
    const businesses = count("SELECT COUNT(*) as c FROM businesses WHERE status = 'published' AND deleted_at IS NULL");
    return { count: businesses + articles, source: "businesses (published) + department articles" };
  }
  if (slug === "learn") {
    const courses = count("SELECT COUNT(*) as c FROM courses WHERE status = 'published'");
    return { count: courses + articles, source: "courses (published) + department articles" };
  }
  if (slug === "advertising") {
    const campaigns = count(
      "SELECT COUNT(*) as c FROM advertising_campaigns WHERE approval_status = 'approved' AND payment_status IN ('verified', 'waived')",
    );
    return { count: campaigns + articles, source: "live advertising_campaigns + department articles" };
  }
  if (slug === "podcasts") {
    const podcasts = count("SELECT COUNT(*) as c FROM podcasts WHERE status = 'published'");
    return { count: podcasts + articles, source: "podcasts (published) + department articles" };
  }
  if (slug === "tv") {
    const videos = count("SELECT COUNT(*) as c FROM videos WHERE status = 'published' AND deleted_at IS NULL");
    return { count: videos + articles, source: "videos (published) + department articles" };
  }
  if (slug === "creators") {
    const posts = count("SELECT COUNT(*) as c FROM creator_posts WHERE status = 'published'");
    return { count: posts + articles, source: "creator_posts (published) + department articles" };
  }
  if (slug === "talent") {
    const talent = count("SELECT COUNT(*) as c FROM talent_profiles WHERE status = 'published'");
    return { count: talent + articles, source: "talent_profiles (published) + department articles" };
  }
  if (slug === "radio" || slug === "music") {
    return { count: articles, source: "department articles only (stream/config separate)" };
  }
  if (slug === "map" || slug === "briefing" || slug === "ask" || slug === "productivity") {
    return { count: articles, source: "platform shell (not a content catalogue)" };
  }

  const moduleHit = modulePublishedCount(slug);
  if (moduleHit) {
    return { count: moduleHit.count + articles, source: `${moduleHit.source} + department articles` };
  }
  return { count: articles, source: "department articles" };
}

/** Real published counts for every public section — never invents listings. */
export function publicSectionInventory(): SectionInventoryRow[] {
  ensureReady();
  return sections.map((section) => {
    const { count: publishedCount, source } = sectionPublishedCount(section.slug);
    return {
      slug: section.slug,
      group: section.group,
      publishedCount,
      status: publishedCount > 0 ? "has_content" : "empty",
      source,
    };
  });
}

export function editorialHeroStatus(): {
  hasLiveMainEditorial: boolean;
  headline: string | null;
} {
  ensureReady();
  const story = getMainEditorialStory(null);
  return {
    hasLiveMainEditorial: Boolean(story && story.original && !story.external),
    headline: story && story.original && !story.external ? story.headline : null,
  };
}

export function renderEditorialReadinessMarkdown(options?: {
  generatedAt?: string;
  dataSource?: string;
}): string {
  const generatedAt = options?.generatedAt || new Date().toISOString();
  const dataSource = options?.dataSource || "local/server SQLite via publicSectionInventory()";
  const rows = publicSectionInventory();
  const hero = editorialHeroStatus();
  const withContent = rows.filter((row) => row.status === "has_content");
  const empty = rows.filter((row) => row.status === "empty");

  const lines = [
    "# Editorial readiness",
    "",
    `Generated: ${generatedAt}`,
    `Data source: ${dataSource}`,
    "",
    "Counts come from live SQLite helpers (`publicSectionInventory`). **Zeros mean empty tables — nothing was invented to fill public sections.**",
    "",
    "## Homepage Main Editorial",
    "",
    hero.hasLiveMainEditorial
      ? `- Live Main Editorial Story: **yes** — ${hero.headline}`
      : "- Live Main Editorial Story: **none** (homepage shows the honest empty state; wires are never used as the hero)",
    "",
    "## Summary",
    "",
    `- Sections with published content: **${withContent.length}**`,
    `- Sections empty: **${empty.length}**`,
    `- Total public sections surveyed: **${rows.length}**`,
    "",
    "## Per-section inventory",
    "",
    "| Section | Group | Published | Status | Source |",
    "| --- | --- | ---: | --- | --- |",
    ...rows.map(
      (row) =>
        `| \`/${row.slug}\` | ${row.group} | ${row.publishedCount} | ${row.status === "has_content" ? "has content" : "empty"} | ${row.source} |`,
    ),
    "",
    "## Empty sections (need real publishing)",
    "",
    ...(empty.length
      ? empty.map((row) => `- \`/${row.slug}\` — ${row.source}`)
      : ["- None — every surveyed section has at least one published row."]),
    "",
    "## Owner / editor actions",
    "",
    "1. Assign staff under Admin → Departments for desks that should publish.",
    "2. Publish original news; schedule Main Editorial via Admin → Hero when a strong original is ready.",
    "3. Add real businesses, events, property, marketplace products and jobs — never seed fake listings.",
    "4. Keep empty states honest until real copy arrives.",
    "",
  ];
  return lines.join("\n");
}

export type PlatformReadiness = {
  hero: ReturnType<typeof editorialHeroStatus>;
  sections: SectionInventoryRow[];
  withContent: number;
  empty: number;
  drafts: number;
  desksUnassigned: Array<{ section_slug: string; editors: number }>;
  featuredBusiness: boolean;
  upcomingEvents: number;
  publishedNotices: number;
  liveOffers: number;
  pendingSubmissions: ReturnType<typeof pendingSubmissionCounts>;
  pendingClaims: number;
};

/** Live ops snapshot for Admin → Readiness — counts only, never invents content. */
export function platformReadiness(): PlatformReadiness {
  ensureReady();
  const inventory = publicSectionInventory();
  const coverage = coverageBySection();
  const now = new Date().toISOString();
  const pending = pendingSubmissionCounts();
  return {
    hero: editorialHeroStatus(),
    sections: inventory,
    withContent: inventory.filter((row) => row.status === "has_content").length,
    empty: inventory.filter((row) => row.status === "empty").length,
    drafts: count("SELECT COUNT(*) as c FROM articles WHERE status = 'draft' AND deleted_at IS NULL"),
    desksUnassigned: coverage.filter((row) => row.editors === 0),
    featuredBusiness: count("SELECT COUNT(*) as c FROM businesses WHERE status = 'published' AND deleted_at IS NULL AND featured = 1") > 0,
    upcomingEvents: count("SELECT COUNT(*) as c FROM events WHERE status = 'published' AND deleted_at IS NULL AND start_at >= ?", now),
    publishedNotices: count(
      "SELECT COUNT(*) as c FROM public_notices WHERE status = 'published' AND deleted_at IS NULL AND (expires_at IS NULL OR expires_at >= ?)",
      now,
    ),
    liveOffers: count(
      "SELECT COUNT(*) as c FROM deals WHERE status = 'published' AND deleted_at IS NULL AND (ends_at IS NULL OR ends_at >= ?)",
      now,
    ),
    pendingSubmissions: pending,
    pendingClaims: pending.claims,
  };
}
