/**
 * Property slug viewing-request form + service flow.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { before, test } from "node:test";
import { loadUser, registerAccount, verifyEmail, type SessionUser } from "../src/server/auth";
import { createRecord, publishRecord } from "../src/server/city";
import { get } from "../src/server/db";
import { useTestDatabase } from "../src/server/init";
import { grantRole } from "../src/server/permissions";
import { listNotifications } from "../src/server/alerts";
import { listOwnerViewingRequests, requestAccommodation, requestViewing, respondToViewingRequest } from "../src/server/platform";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const slugPage = path.join(root, "src", "app", "[locale]", "[section]", "[slug]", "page.tsx");

let owner: SessionUser;
let buyer: SessionUser;
let admin: SessionUser;

function account(prefix: string, roles: string[] = []): SessionUser {
  const email = `${prefix}-${Math.random().toString(16).slice(2)}@example.com`;
  const created = registerAccount({
    email,
    password: "password123",
    displayName: prefix,
    dateOfBirth: "1990-04-04",
    acceptedTerms: true,
    guardianConsent: false,
    locale: "en",
    ip: email,
  });
  verifyEmail(created.verifyToken);
  for (const role of roles) grantRole(created.userId, role);
  return loadUser(created.userId)!;
}

before(() => {
  useTestDatabase(fs.mkdtempSync(path.join(os.tmpdir(), "rt-property-viewing-")));
  owner = account("prop-owner", ["property_agent"]);
  buyer = account("prop-buyer");
  admin = account("prop-admin", ["administrator"]);
});

test("property slug page exposes viewing request form wiring", () => {
  assert.equal(fs.existsSync(slugPage), true);
  const source = fs.readFileSync(slugPage, "utf8");
  assert.match(source, /propertyVisitAction/);
  assert.match(source, /Request a viewing/);
  assert.match(source, /datetime-local/);
  assert.match(source, /section === "property"/);
  assert.match(source, /Sign in/);
  assert.match(source, /request a viewing or a stay/);
  assert.match(source, /SectionHeading/);
  assert.match(source, /StatusPill/);
  assert.match(source, /Account → Listings/);
});

test("published property accepts a viewing request; unpublished does not", () => {
  const propertyId = createRecord(owner, "property", {
    title: "Viewing request suite flat",
    listing_type: "rent",
    property_type: "apartment",
    description: "A test flat used only for viewing-request coverage.",
    price_cents: "4200.00",
  });
  assert.throws(() => requestViewing(buyer, propertyId, "2026-12-12T09:30", "Too early"), /not found/i);
  publishRecord(admin, "property", propertyId);
  const viewingId = requestViewing(buyer, propertyId, "2026-12-12T09:30", "Morning slot");
  const row = get<{ status: string; note: string; property_id: string }>(
    "SELECT status, note, property_id FROM viewing_requests WHERE id = ?",
    viewingId,
  );
  assert.equal(row?.status, "requested");
  assert.equal(row?.property_id, propertyId);
  assert.match(String(row?.note), /Morning/);
  assert.ok(listOwnerViewingRequests(owner.id).some((item) => item.id === viewingId));
  assert.ok(listNotifications(owner.id).some((item) => /Viewing request/i.test(String(item.title))));
  respondToViewingRequest(owner, viewingId, "scheduled");
  assert.equal(get<{ status: string }>("SELECT status FROM viewing_requests WHERE id = ?", viewingId)?.status, "scheduled");
  assert.ok(listNotifications(buyer.id).some((item) => /Viewing scheduled/i.test(String(item.title))));
  assert.throws(() => requestViewing(buyer, propertyId, "   ", "no when"), /viewing time/i);

  const stayId = requestAccommodation(buyer, propertyId, "2026-12-20", "2026-12-22");
  assert.equal(get<{ status: string }>("SELECT status FROM accommodation_requests WHERE id = ?", stayId)?.status, "requested");
  assert.ok(listNotifications(owner.id).some((item) => /Stay request/i.test(String(item.title))));
});
