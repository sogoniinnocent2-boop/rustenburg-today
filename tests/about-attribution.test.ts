import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { FOUNDER_ATTRIBUTION } from "../src/lib/founder-attribution";
import { t } from "../src/lib/i18n";

test("About page states The Elite Crew (Pty) Ltd founding attribution exactly", () => {
  assert.equal(FOUNDER_ATTRIBUTION, "Rustenburg Today was created and founded by The Elite Crew (Pty) Ltd.");
  const page = readFileSync(new URL("../src/app/[locale]/about/page.tsx", import.meta.url), "utf8");
  assert.match(page, /FOUNDER_ATTRIBUTION/);
  assert.match(page, /data-testid="founder-attribution"/);
  assert.doesNotMatch(page, /Elite Go/i);
  assert.ok(page.includes('from "@/lib/founder-attribution"'));
  assert.match(FOUNDER_ATTRIBUTION, /The Elite Crew \(Pty\) Ltd/);
});

test("About page still exposes existing about copy for every locale", () => {
  for (const locale of ["en", "af", "tn"] as const) {
    assert.ok(t(locale, "about.body").length > 40);
    assert.ok(t(locale, "footer.notOfficial").length > 10);
  }
});
