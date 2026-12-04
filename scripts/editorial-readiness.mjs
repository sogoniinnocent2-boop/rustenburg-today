/**
 * Writes docs/EDITORIAL_READINESS.md from live SQLite via publicSectionInventory().
 * Does not invent content. Uses the same DATA_DIR / DB as the running app.
 *
 * Usage: npx tsx scripts/editorial-readiness.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = process.cwd();
const readinessUrl = pathToFileURL(path.join(root, "src/server/editorial-readiness.ts")).href;
const { renderEditorialReadinessMarkdown, publicSectionInventory, editorialHeroStatus } = await import(readinessUrl);

const dataSource = process.env.DATA_DIR
  ? `DATA_DIR=${process.env.DATA_DIR} via publicSectionInventory()`
  : "default data/ SQLite via publicSectionInventory()";

const md = renderEditorialReadinessMarkdown({
  generatedAt: new Date().toISOString(),
  dataSource,
});

const out = path.join(root, "docs", "EDITORIAL_READINESS.md");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, md, "utf8");

const rows = publicSectionInventory();
const hero = editorialHeroStatus();
const filled = rows.filter((row) => row.status === "has_content").length;
console.log(
  JSON.stringify(
    {
      wrote: out,
      sections: rows.length,
      withContent: filled,
      empty: rows.length - filled,
      mainEditorial: hero.hasLiveMainEditorial,
    },
    null,
    2,
  ),
);
