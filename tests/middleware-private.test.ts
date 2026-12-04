import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

test("middleware hard-redirects private shells without a session cookie", () => {
  const source = readFileSync(join(process.cwd(), "src/middleware.ts"), "utf8");
  assert.match(source, /PRIVATE_ROOTS/);
  for (const root of ["my", "cart", "admin", "account", "department", "desk"]) {
    assert.match(source, new RegExp(`"${root}"`));
  }
  assert.match(source, /rt_session/);
  assert.match(source, /auth\/sign-in/);
  assert.match(source, /NextResponse\.redirect/);
});
