import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { before, test } from "node:test";
import { ensureReady, useTestDatabase } from "../src/server/init";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Critical Wave 1 page modules — inventory only (no HTTP server). */
const CRITICAL_PAGES = [
  "src/app/[locale]/my/page.tsx",
  "src/app/[locale]/cart/page.tsx",
  "src/app/[locale]/education/page.tsx",
  "src/app/[locale]/payments/return/page.tsx",
] as const;

before(() => {
  useTestDatabase(fs.mkdtempSync(path.join(os.tmpdir(), "rt-local-route-inventory-")));
  ensureReady();
});

test("ensureReady leaves critical page modules on disk", () => {
  ensureReady();
  for (const rel of CRITICAL_PAGES) {
    const full = path.join(root, rel);
    assert.equal(fs.existsSync(full), true, `missing page module: ${rel}`);
  }
});
