/** Read-only production content counts via chunked SSH upload. */
import { spawnSync } from "node:child_process";
import fs from "node:fs";

function railwaySsh(remoteCmd) {
  return spawnSync(`railway ssh -- ${JSON.stringify(remoteCmd)}`, {
    encoding: "utf8",
    shell: true,
    cwd: process.cwd(),
    env: process.env,
    maxBuffer: 10 * 1024 * 1024,
  });
}

const js = `
const { DatabaseSync } = require("node:sqlite");
const db = new DatabaseSync("/data/rustenburg.db", { readOnly: true });
const c = (sql) => db.prepare(sql).get().c;
const out = {
  users: c("SELECT COUNT(*) as c FROM users WHERE status='active'"),
  articlesPub: c("SELECT COUNT(*) as c FROM articles WHERE status='published' AND IFNULL(is_demo,0)=0"),
  articlesDemo: c("SELECT COUNT(*) as c FROM articles WHERE IFNULL(is_demo,0)=1"),
  articlesByDepartment: c("SELECT COUNT(*) as c FROM articles WHERE department_slug IS NOT NULL AND department_slug != '' AND deleted_at IS NULL"),
  articlesPublishedDept: c("SELECT COUNT(*) as c FROM articles WHERE status='published' AND IFNULL(is_demo,0)=0 AND department_slug IS NOT NULL AND department_slug != '' AND deleted_at IS NULL"),
  businesses: c("SELECT COUNT(*) as c FROM businesses WHERE deleted_at IS NULL"),
  products: c("SELECT COUNT(*) as c FROM products WHERE listing_status='published' AND deleted_at IS NULL"),
  jobs: c("SELECT COUNT(*) as c FROM jobs WHERE status='published'"),
  events: c("SELECT COUNT(*) as c FROM events WHERE status='published'"),
  campaignsLive: c("SELECT COUNT(*) as c FROM advertising_campaigns WHERE status='live'"),
  campaignsPending: c("SELECT COUNT(*) as c FROM advertising_campaigns WHERE approval_status='pending'"),
  paymentsVerified: c("SELECT COUNT(*) as c FROM payments WHERE status='verified'"),
  orders: c("SELECT COUNT(*) as c FROM marketplace_orders"),
  plans: c("SELECT COUNT(*) as c FROM business_subscriptions"),
  posts: c("SELECT COUNT(*) as c FROM community_posts WHERE status='published'"),
  assignments: c("SELECT COUNT(*) as c FROM department_assignments"),
  deskUsers: c("SELECT COUNT(DISTINCT user_id) as c FROM department_assignments"),
  podcasts: c("SELECT COUNT(*) as c FROM podcasts"),
  videos: c("SELECT COUNT(*) as c FROM videos"),
  properties: c("SELECT COUNT(*) as c FROM properties WHERE deleted_at IS NULL")
};
console.log(JSON.stringify(out));
`;

const b64 = Buffer.from(js, "utf8").toString("base64");
railwaySsh("rm -f /tmp/fa.b64 /tmp/fa.js");
for (let i = 0; i < b64.length; i += 120) {
  railwaySsh(`printf '%s' '${b64.slice(i, i + 120)}' >> /tmp/fa.b64`);
}
const run = railwaySsh("base64 -d /tmp/fa.b64 > /tmp/fa.js && node /tmp/fa.js && rm -f /tmp/fa.js /tmp/fa.b64");
const line = (run.stdout || "")
  .split(/\r?\n/)
  .map((l) => l.trim())
  .find((l) => l.startsWith("{"));
if (!line) {
  console.error((run.stderr || run.stdout || "no output").slice(0, 1000));
  process.exit(1);
}
const data = JSON.parse(line);
fs.mkdirSync("evidence/functional-audit", { recursive: true });
fs.writeFileSync("evidence/functional-audit/prod-content-counts.json", JSON.stringify(data, null, 2));
console.log(JSON.stringify(data, null, 2));
