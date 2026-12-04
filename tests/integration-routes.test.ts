import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { before, test } from "node:test";
import { loadUser, registerAccount, verifyEmail, type SessionUser } from "../src/server/auth";
import { listPlans } from "../src/server/commercial";
import { AppError } from "../src/server/errors";
import { financeSnapshot } from "../src/server/finance";
import { ensureReady, useTestDatabase } from "../src/server/init";
import { paymentProviderStatus } from "../src/server/payments";
import { grantRole } from "../src/server/permissions";

function account(prefix: string): SessionUser {
  const email = `${prefix}-${Math.random().toString(16).slice(2)}@example.com`;
  const created = registerAccount({
    email,
    password: "password123",
    displayName: prefix,
    dateOfBirth: "1990-01-01",
    acceptedTerms: true,
    guardianConsent: false,
    locale: "en",
    ip: email,
  });
  verifyEmail(created.verifyToken);
  const user = loadUser(created.userId);
  if (!user) throw new Error("missing user");
  return user;
}

let resident: SessionUser;
let admin: SessionUser;

before(() => {
  useTestDatabase(fs.mkdtempSync(path.join(os.tmpdir(), "rt-integration-routes-")));
  ensureReady();
  resident = account("resident");
  admin = account("admin");
  grantRole(admin.id, "administrator");
  admin = loadUser(admin.id)!;
});

test("ensureReady leaves critical commercial audiences listable", () => {
  ensureReady();
  const all = listPlans("all");
  assert.ok(Array.isArray(all));
  assert.ok(typeof listPlans === "function");
  for (const audience of ["business", "resident", "creator"] as const) {
    const plans = listPlans(audience);
    assert.ok(Array.isArray(plans), `listPlans(${audience}) must return an array`);
  }
});

test("financeSnapshot is admin-gated", () => {
  ensureReady();
  assert.throws(() => financeSnapshot(resident), (error: unknown) => {
    assert.ok(error instanceof AppError || error instanceof Error);
    return true;
  });
  const snap = financeSnapshot(admin);
  assert.ok(snap);
  assert.equal(typeof snap.marketplaceCommissionBps, "number");
});

test("paymentProviderStatus reports an honest disabled or configured state", () => {
  ensureReady();
  const status = paymentProviderStatus();
  assert.equal(typeof status.provider, "string");
  assert.equal(typeof status.enabled, "boolean");
  assert.ok(status.reason.length > 8);
  if (!status.enabled) {
    assert.match(status.reason, /disabled|not set|not configured|No payment provider/i);
  }
});
