import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { before, test } from "node:test";
import { cityDiscovery } from "../src/server/discover";
import { platformReadiness, publicSectionInventory } from "../src/server/editorial-readiness";
import { useTestDatabase } from "../src/server/init";
import { manageableSections } from "../src/server/departments";

before(() => {
  useTestDatabase(fs.mkdtempSync(path.join(os.tmpdir(), "rt-readiness-")));
});

test("platformReadiness reports honest empty inventory and staffing gaps", () => {
  const snap = platformReadiness();
  assert.equal(typeof snap.withContent, "number");
  assert.equal(typeof snap.empty, "number");
  assert.equal(snap.sections.length, publicSectionInventory().length);
  assert.ok(snap.desksUnassigned.length <= manageableSections().length);
  assert.equal(snap.featuredBusiness, false);
  assert.equal(snap.hero.hasLiveMainEditorial, false);
  assert.equal(snap.pendingSubmissions.total, 0);
  assert.equal(snap.pendingClaims, 0);
});

test("business of the week never falls back to a random listing", () => {
  const city = cityDiscovery(null);
  assert.equal(city.businessOfWeek, null);
});
