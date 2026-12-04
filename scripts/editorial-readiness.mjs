/**
 * Writes docs/EDITORIAL_READINESS.md from live public catalogue counts.
 * Uses production HTTP public pages + health — does not invent content.
 * For DB-accurate counts in CI, prefer server helpers in a future Node harness.
 */
import fs from "node:fs";
import path from "node:path";

const base = process.env.RT_PUBLIC_BASE || "https://www.rustenburgtoday.co.za";
const routes = [
  ["/en", "Homepage"],
  ["/en/news", "News"],
  ["/en/business", "Business directory"],
  ["/en/marketplace", "Marketplace"],
  ["/en/property", "Property"],
  ["/en/events", "Events"],
  ["/en/tickets", "Tickets"],
  ["/en/jobs", "Jobs"],
  ["/en/education", "Education"],
  ["/en/community", "Community"],
  ["/en/notices", "Public notices"],
  ["/en/tourism", "Tourism"],
];

const rows = [];
for (const [route, label] of routes) {
  const res = await fetch(base + route, { redirect: "manual", headers: { "user-agent": "rt-editorial-readiness" } });
  const html = await res.text();
  const emptyHints =
    /No published|Nothing is|waiting|empty|not published yet|No matches|No items/i.test(html) &&
    !/font-serif text-(?:2|3|4)xl[^<]{0,80}<\/(?:a|h2|h3|p)>/i.test(html.slice(0, 8000));
  rows.push({
    label,
    route,
    status: res.status,
    likelySparse: emptyHints,
    bytes: html.length,
  });
}

const health = await (await fetch(base + "/api/v1/health")).json();
const md = `# Editorial readiness (public probe)

Generated: ${new Date().toISOString()}  
Base: ${base}  
Health users: ${health?.data?.users ?? "n/a"}

This report does **not** invent articles. Sparse pages need real editor/staff publishing via department desks and admin CMS.

| Section | Route | HTTP | Probe note |
| --- | --- | --- | --- |
${rows
  .map((r) => `| ${r.label} | \`${r.route}\` | ${r.status} | ${r.likelySparse ? "Likely empty / sparse UI" : "Has substantial markup (may still need editorial fill)"} |`)
  .join("\n")}

## Owner / editor actions

1. Assign staff (Admin → Departments) for desks that publish.
2. Publish original news; set Main Editorial Story for homepage hero.
3. Add real businesses, events (with tickets), property, marketplace products, jobs.
4. Keep empty states honest — do not seed fake listings.
`;

const out = path.join(process.cwd(), "docs", "EDITORIAL_READINESS.md");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, md);
console.log("Wrote", out);
