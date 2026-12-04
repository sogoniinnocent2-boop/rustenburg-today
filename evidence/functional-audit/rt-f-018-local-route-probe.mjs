import fs from "node:fs";

const base = "http://127.0.0.1:3018";
const uaDesktop =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const uaMobile =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

async function probe(path, ua, redirect = "manual") {
  const res = await fetch(base + path, {
    headers: { "user-agent": ua },
    redirect,
  });
  const location = res.headers.get("location") || "";
  const body = redirect === "manual" && (res.status === 301 || res.status === 302 || res.status === 307 || res.status === 308)
    ? ""
    : await res.text();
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
rows.push(await probe("/en/learners-licence", uaDesktop));
rows.push(await probe("/en/learners-licence", uaMobile));
rows.push(await probe("/af/learners-licence", uaDesktop));
rows.push(await probe("/tn/learners-licence", uaDesktop));
rows.push(await probe("/en/k53", uaDesktop));
rows.push(await probe("/en/practice/k53", uaDesktop));
rows.push(await probe("/en/features", uaDesktop));
rows.push(await probe("/en/plans", uaDesktop));
rows.push(await probe("/en/tutors", uaDesktop));
rows.push(await probe("/en/productivity", uaDesktop));
rows.push(await probe("/en/k53", uaDesktop, "follow"));
rows.push(await probe("/en/practice/k53", uaDesktop, "follow"));

fs.writeFileSync("evidence/functional-audit/rt-f-018-local-route-results.json", JSON.stringify(rows, null, 2));
console.log(JSON.stringify(rows, null, 2));
