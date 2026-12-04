/**
 * Responsive route probe — fetches public shells at viewport widths 360 / 768 / 1280
 * and scans HTML for obvious breakage or horizontal-overflow risk markers.
 *
 * Usage:
 *   node scripts/responsive-route-probe.mjs
 *   TARGET_BASE=http://127.0.0.1:3000 node scripts/responsive-route-probe.mjs
 *   node scripts/responsive-route-probe.mjs https://www.rustenburgtoday.co.za
 */
import fs from "node:fs";
import path from "node:path";

const WIDTHS = [360, 768, 1280];
const ROUTES = [
  "/en",
  "/en/news",
  "/en/news/official",
  "/en/marketplace",
  "/en/events",
  "/en/jobs",
  "/en/map",
  "/en/business",
  "/en/property",
  "/en/community",
  "/en/auth/sign-in",
  "/en/auth/sign-up",
  "/en/auth/forgot",
  "/en/search",
  "/en/about",
];

const argvBase = process.argv.find((arg) => arg.startsWith("http://") || arg.startsWith("https://"));
const BASE = (argvBase || process.env.TARGET_BASE || "http://127.0.0.1:3000").replace(/\/$/, "");
const OUT = path.resolve("evidence/responsive/route-probe.json");
const TIMEOUT_MS = Number(process.env.PROBE_TIMEOUT_MS || 20000);

/** @param {string} html @param {string} route @param {number} width */
function scan(html, route, width) {
  /** @type {string[]} */
  const markers = [];
  const authRoute = /\/auth\//.test(route);

  if (!/name=["']viewport["'][^>]*content=["'][^"']*width=device-width/i.test(html)) {
    markers.push("missing_viewport_meta");
  }

  if (/Internal Server Error|Application error|Something went wrong/i.test(html)) {
    markers.push("error_page_text");
  }
  if (/(\bat\s+\w+\.|\bTypeError:|\bReferenceError:)/.test(html) && /<pre|__NEXT_DATA__/.test(html)) {
    markers.push("possible_stack_trace");
  }

  if (authRoute) {
    const hasPremiumAuth = html.includes("rt-auth-page") && html.includes("rt-auth-card");
    const hasLegacyAuthShell = html.includes("app-frame") && /<form\b/i.test(html);
    if (!hasPremiumAuth && !hasLegacyAuthShell) markers.push("missing_auth_shell");
  } else {
    if (!html.includes("app-frame")) markers.push("missing_app_frame");
    if (!html.includes("site-bar")) markers.push("missing_site_bar");
    if (width < 768 && !/\bdock\b/.test(html)) markers.push("missing_mobile_dock_markup");
    if (width >= 768 && !/\bbar-nav\b/.test(html)) markers.push("missing_primary_nav_markup");
  }

  for (const match of html.matchAll(/style="[^"]*(?:min-width|width)\s*:\s*(\d+(?:\.\d+)?)px/gi)) {
    const px = Number(match[1]);
    if (px > width + 1) markers.push(`inline_fixed_width_${px}_exceeds_${width}`);
  }
  if (/style="[^"]*100vw/i.test(html)) markers.push("inline_100vw");
  if (/\boverflow-x\s*:\s*scroll\b/i.test(html) && /<body/i.test(html)) {
    markers.push("body_overflow_x_scroll");
  }

  const wideTables = (html.match(/<table\b/gi) || []).length;
  const wrappedTables = (html.match(/overflow-x-auto[\s\S]{0,400}<table\b/gi) || []).length
    + (html.match(/<div[^>]*overflow-x-auto[^>]*>[\s\S]{0,400}<table\b/gi) || []).length;
  if (wideTables > wrappedTables) markers.push("unwrapped_table_risk");

  return markers;
}

/**
 * @param {string} route
 * @param {number} width
 */
async function probe(route, width) {
  const url = `${BASE}${route}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      redirect: "manual",
      signal: controller.signal,
      headers: {
        "User-Agent": `RustenburgToday-ResponsiveProbe/${width}`,
        "Sec-CH-Viewport-Width": String(width),
        "Viewport-Width": String(width),
        "X-RT-Probe-Width": String(width),
      },
    });
    const text = await res.text();
    const markers = res.status >= 500 ? ["http_5xx", ...scan(text, route, width)] : scan(text, route, width);
    if (res.status >= 400 && res.status < 500 && res.status !== 404) markers.push(`http_${res.status}`);
    return {
      route,
      width,
      status: res.status,
      location: res.headers.get("location") || "",
      bytes: text.length,
      markers,
      ok: markers.length === 0 && res.status > 0 && res.status < 400,
    };
  } catch (err) {
    return {
      route,
      width,
      status: 0,
      location: "",
      bytes: 0,
      markers: ["fetch_failed"],
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

/** @type {Awaited<ReturnType<typeof probe>>[]} */
const results = [];
for (const route of ROUTES) {
  for (const width of WIDTHS) {
    results.push(await probe(route, width));
  }
}

const failures = results.filter((r) => !r.ok);
const report = {
  base: BASE,
  widths: WIDTHS,
  routes: ROUTES,
  checkedAt: new Date().toISOString(),
  total: results.length,
  failures: failures.length,
  results,
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(report, null, 2));

const summary = {
  base: BASE,
  matrix: `${ROUTES.length} routes × ${WIDTHS.length} widths`,
  probes: results.length,
  failures: failures.length,
  sampleFailures: failures.slice(0, 12).map((r) => ({
    route: r.route,
    width: r.width,
    status: r.status,
    markers: r.markers,
  })),
  evidence: OUT,
};

console.log(JSON.stringify(summary, null, 2));
process.exitCode = failures.length > 0 ? 1 : 0;