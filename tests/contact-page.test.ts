import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { t } from "../src/lib/i18n";

test("contact page uses the documented privacy mailbox only", () => {
  const source = readFileSync(new URL("../src/app/[locale]/contact/page.tsx", import.meta.url), "utf8");
  assert.match(source, /privacy@rustenburg\.today/);
  assert.doesNotMatch(source, /\+27\d|href="tel:|tel:\+/i);
  assert.doesNotMatch(source, /Local Municipality/i);
  assert.match(source, /mailto:\$\{PRIVACY_MAIL\}/);
});

test("contact copy exists for every locale", () => {
  for (const locale of ["en", "af", "tn"] as const) {
    assert.equal(typeof t(locale, "contact"), "string");
    assert.equal(typeof t(locale, "contact.blurb"), "string");
    assert.equal(typeof t(locale, "contact.emailButton"), "string");
    assert.ok(t(locale, "contact.blurb").length > 20);
  }
});
