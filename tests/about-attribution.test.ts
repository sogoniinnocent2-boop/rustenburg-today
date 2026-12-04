import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { FOUNDER_ATTRIBUTION } from "../src/app/[locale]/about/page";
import { t } from "../src/lib/i18n";

test("About page states The Elite Crew (Pty) Ltd founding attribution exactly", () => {
  assert.equal(FOUNDER_ATTRIBUTION, "Rustenburg Today was created and founded by The Elite Crew (Pty) Ltd.");
  const source = readFileSync(new URL("../src/app/[locale]/about/page.tsx", import.meta.url), "utf8");
  assert.match(source, /FOUNDER_ATTRIBUTION/);
  assert.match(source, /data-testid="founder-attribution"/);
  assert.doesNotMatch(source, /Elite Go/i);
  assert.match(source, /The Elite Crew \(Pty\) Ltd/);
});

test("About page still exposes existing about copy for every locale", () => {
  for (const locale of ["en", "af", "tn"] as const) {
    assert.ok(t(locale, "about.body").length > 40);
    assert.ok(t(locale, "footer.notOfficial").length > 10);
  }
});
