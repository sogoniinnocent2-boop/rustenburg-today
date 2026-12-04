/** Read-only production smoke for functional audit. No writes. */
import fs from "node:fs";
import https from "node:https";
import { URL } from "node:url";

const BASE = "https://www.rustenburgtoday.co.za";
const outDir = "evidence/functional-audit";
fs.mkdirSync(outDir, { recursive: true });

const sections = [
  "news","community","podcasts","tv","radio","music","talent","marketplace","jobs","learn","events","business","advertising","property","food","sports","youth","support","transport","tourism","health","voice","deals","competitions","history","services","agriculture","faith","family","technology","productivity","notices","creators","map","briefing","ask",
];

const special = [
  "/en","/en/search","/en/plans","/en/features","/en/about","/en/media","/en/live","/en/watch","/en/edition","/en/saved","/en/story","/en/network","/en/study","/en/k53","/en/languages","/en/tools","/en/play","/en/tutors","/en/planner","/en/appointments","/en/invoices","/en/books","/en/desks","/en/tickets","/en/loyalty","/en/safetrack","/en/safetrack/desk","/en/history/rustenburg","/en/practice/k53","/en/legal/privacy","/en/legal/terms","/en/auth/sign-in","/en/auth/sign-up","/en/auth/forgot","/en/department","/en/admin","/en/account","/en/desk","/robots.txt","/sitemap.xml","/api/v1/health",
];

const newsNew = sections.map((s) => `/en/${s}/new`);
const paths = [
  ...special,
  ...sections.map((s) => `/en/${s}`),
  ...newsNew,
];

function request(path) {
  return new Promise((resolve) => {
    const url = new URL(BASE + path);
    const req = https.request(
      { hostname: url.hostname, path: url.pathname + url.search, method: "GET", timeout: 25000 },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const body = Buffer.concat(chunks).toString("utf8");
          resolve({
            path,
            status: res.statusCode || 0,
            location: res.headers.location || "",
            bytes: body.length,
            title: (body.match(/<title[^>]*>([^<]+)<\/title>/i) || [])[1]?.trim() || null,
            hasPasswordForm: /name="password"/i.test(body),
            hasEmptyHint: /No .* yet|nothing published|empty|not connected|Checkout stays|stays closed|Card and wallet checkout is not active|Payments are not connected|preview/i.test(body),
            hasErrorText: /Something went wrong|Internal Server Error|Application error/i.test(body),
            oauthBlocked: /needs a client id|credentials missing|not configured|Google.*missing|Facebook.*missing|Apple.*missing/i.test(body),
            paymentHonesty: /checkout is not active|Payments are not connected|payment provider|payment_mode|preview/i.test(body),
            linkCount: (body.match(/href="/g) || []).length,
            formCount: (body.match(/<form\b/gi) || []).length,
            buttonCount: (body.match(/<button\b/gi) || []).length,
          });
        });
      },
    );
    req.on("error", (err) => resolve({ path, status: 0, error: String(err.message) }));
    req.on("timeout", () => {
      req.destroy();
      resolve({ path, status: 0, error: "timeout" });
    });
    req.end();
  });
}

const results = [];
for (const path of paths) {
  results.push(await request(path));
}

const summary = {
  stamped: new Date().toISOString(),
  base: BASE,
  total: results.length,
  byStatus: {},
  failures: results.filter((r) => !r.status || r.status >= 500 || r.hasErrorText),
  redirects: results.filter((r) => r.status >= 300 && r.status < 400),
  emptyish: results.filter((r) => r.status === 200 && r.hasEmptyHint).map((r) => r.path),
  oauthBlockedPages: results.filter((r) => r.oauthBlocked).map((r) => r.path),
  paymentHonestyPages: results.filter((r) => r.paymentHonesty).map((r) => r.path),
  results,
};

for (const r of results) {
  const key = String(r.status);
  summary.byStatus[key] = (summary.byStatus[key] || 0) + 1;
}

fs.writeFileSync(`${outDir}/route-smoke.json`, JSON.stringify(summary, null, 2));
console.log(JSON.stringify({ total: summary.total, byStatus: summary.byStatus, failures: summary.failures.map((f) => ({ path: f.path, status: f.status, error: f.error })), redirectCount: summary.redirects.length, emptyishCount: summary.emptyish.length }, null, 2));
