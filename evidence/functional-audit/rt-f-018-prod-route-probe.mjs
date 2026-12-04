import fs from "node:fs";

const base = "https://www.rustenburgtoday.co.za";
const uaDesktop =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const uaMobile =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

async function probe(path, ua, redirect = "manual") {
  const res = await fetch(base + path, { headers: { "user-agent": ua }, redirect });
  const location = res.headers.get("location") || "";
  const isRedirect = [301, 302, 307, 308].includes(res.status);
  const body = redirect === "manual" && isRedirect ? "" : await res.text();
  return {
    path,
    ua: ua.includes("iPhone") ? "mobile" : "desktop",
    status: res.status,
    location,
    brand: /Elite Learner/.test(body),
    desc: /Prepare for your South African learner/.test(body),
    disclaimer: /not an[\s\S]{0,40}official examination paper/i.test(body),
    qIds: (body.match(/k53-(side|red|stop|urban)/g) || []).length,
    publicK53: /K53 practice|K53 notes/.test(body),
  };
}

const rows = [];
for (const path of ["/en/learners-licence", "/af/learners-licence", "/tn/learners-licence"]) {
  rows.push(await probe(path, uaDesktop));
}
rows.push(await probe("/en/learners-licence", uaMobile));
rows.push(await probe("/en/k53", uaDesktop));
rows.push(await probe("/en/practice/k53", uaDesktop));
rows.push(await probe("/en/k53", uaDesktop, "follow"));
rows.push(await probe("/en/practice/k53", uaDesktop, "follow"));
for (const path of ["/en/features", "/en/plans", "/en/tutors", "/en/productivity", "/en", "/en/news", "/en/contact", "/en/about"]) {
  rows.push(await probe(path, uaDesktop));
}
const health = await fetch(base + "/api/v1/health");
const healthBody = await health.text();
rows.push({ path: "/api/v1/health", status: health.status, body: healthBody, brand: false, publicK53: false });

fs.mkdirSync("evidence/functional-audit", { recursive: true });
fs.writeFileSync("evidence/functional-audit/rt-f-018-prod-route-results.json", JSON.stringify(rows, null, 2));
console.log(JSON.stringify(rows, null, 2));
