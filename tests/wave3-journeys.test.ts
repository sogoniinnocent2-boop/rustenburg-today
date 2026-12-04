/**
 * Wave 3 — service-level coverage for the 28 master journeys.
 * Uses the existing tsx --test + SQLite harness. Never invents paid state;
 * sandbox charge paths that need Paystack secrets are asserted unpaid / complimentary only.
 *
 * Journey map (covered here unless noted):
 * 1 register · 2 verify email · 3 sign-in · 4 reset · 5 profile · 6 save · 7 search
 * 8 ticket hold unpaid · 9 view complimentary ticket · 10 QR scan
 * 11–14 organiser role → create → pending → approve · 15 organiser sales report
 * 16–18 property create → approve → viewing · 19–20 business register → admin verify
 * 21–23 product publish → cart → unpaid checkout · 24–25 campaign create → approve (still unpaid)
 * 26–27 desk/editorial publish + featured · 28 admin analytics
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { before, test } from "node:test";
import {
  decideRoleRequest,
  loadUser,
  loginAccount,
  logoutCookie,
  registerAccount,
  requestPasswordReset,
  requestPrivilegedRole,
  resetPassword,
  updateProfile,
  userFromCookie,
  verifyEmail,
  type SessionUser,
} from "../src/server/auth";
import { createEvent, createRecord, listEvents, publishEvent, publishRecord } from "../src/server/city";
import {
  addToCart,
  checkoutCart,
  createCampaign,
  createProduct,
  listAdvertiserCampaigns,
  listCart,
  liveCampaigns,
  moderateProduct,
  refuseBrowserPayment,
  registerBusiness,
  reviewCampaign,
  verifyBusiness,
} from "../src/server/commerce";
import { get, run } from "../src/server/db";
import { assignDepartment } from "../src/server/departments";
import {
  createArticle,
  listArticles,
  publishDeskArticle,
  reviewArticle,
  submitArticle,
} from "../src/server/editorial";
import { namedBookmarks, toggleBookmark } from "../src/server/engage";
import { analyticsSnapshot } from "../src/server/finance";
import { useTestDatabase } from "../src/server/init";
import { grantRole } from "../src/server/permissions";
import {
  addTicketType,
  createTicketOrder,
  issueComplimentary,
  listMyTickets,
  listMyUnpaidTicketOrders,
  listOwnerViewingRequests,
  organiserEventReport,
  requestViewing,
  respondToViewingRequest,
  scanTicket,
} from "../src/server/platform";
import { searchPlatform } from "../src/server/search";
import { collectPublicAnalytics } from "../src/server/store";
import { saveUploadBytes } from "../src/server/uploads";

const PASSWORD = "password123";
const PASSWORD_NEXT = "password456";

let member: SessionUser;
let neighbour: SessionUser;
let organiser: SessionUser;
let seller: SessionUser;
let buyer: SessionUser;
let advertiser: SessionUser;
let agent: SessionUser;
let desk: SessionUser;
let admin: SessionUser;

function account(prefix: string, roles: string[] = []): SessionUser {
  const email = `${prefix}-${Math.random().toString(16).slice(2)}@example.invalid`;
  const created = registerAccount({
    email,
    password: PASSWORD,
    displayName: prefix,
    dateOfBirth: "1990-06-15",
    acceptedTerms: true,
    guardianConsent: false,
    locale: "en",
    ip: email,
  });
  verifyEmail(created.verifyToken);
  for (const role of roles) grantRole(created.userId, role);
  return loadUser(created.userId)!;
}

function approveRole(user: SessionUser, roleName: string): SessionUser {
  requestPrivilegedRole(user, roleName);
  const request = get<{ id: string }>(
    "SELECT id FROM role_requests WHERE user_id = ? AND role_name = ? AND status = 'pending'",
    user.id,
    roleName,
  );
  assert.ok(request, `pending ${roleName} request`);
  decideRoleRequest(admin, request!.id, true);
  return loadUser(user.id)!;
}

function clearArticleRate(userId: string): void {
  run("DELETE FROM rate_limits WHERE bucket = ?", `article:${userId}`);
}

before(() => {
  useTestDatabase(fs.mkdtempSync(path.join(os.tmpdir(), "rt-wave3-journeys-")));
  admin = account("w3-admin", ["administrator"]);
  member = account("w3-member");
  neighbour = account("w3-neighbour");
  organiser = account("w3-organiser");
  seller = account("w3-seller");
  buyer = account("w3-buyer", ["buyer"]);
  advertiser = account("w3-advertiser", ["advertiser"]);
  agent = account("w3-agent", ["property_agent"]);
  desk = account("w3-desk");
  organiser = approveRole(organiser, "event_organiser");
  seller = approveRole(seller, "seller");
  seller = approveRole(seller, "business_owner");
});

test("journeys 1–5: register, verify, sign-in, reset, profile (+ logout)", () => {
  const email = `w3-auth-${Math.random().toString(16).slice(2)}@example.invalid`;
  const created = registerAccount({
    email,
    password: PASSWORD,
    displayName: "Wave3 Auth",
    dateOfBirth: "1992-03-03",
    acceptedTerms: true,
    guardianConsent: false,
    locale: "en",
    ip: email,
  });
  assert.ok(created.verifyToken);
  assert.ok(created.userId);
  const verified = verifyEmail(created.verifyToken);
  assert.equal(verified.email, email);

  const session = loginAccount(email, PASSWORD);
  assert.equal(session.user.id, created.userId);
  assert.ok(userFromCookie(session.cookie)?.id);

  logoutCookie(session.cookie);
  assert.equal(userFromCookie(session.cookie), null);

  const reset = requestPasswordReset(email, "en");
  assert.ok(reset.token);
  resetPassword(reset.token!, PASSWORD_NEXT);
  assert.throws(() => loginAccount(email, PASSWORD), /password|incorrect|sign in/i);
  const again = loginAccount(email, PASSWORD_NEXT);

  const photo = saveUploadBytes(
    again.user,
    Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    ),
    "wave3-portrait.png",
    "image",
  );
  updateProfile(again.user, {
    displayName: "Wave3 Profile",
    visibility: "public",
    biography: "Service-level profile edit for the Wave 3 journey suite.",
    avatarUrl: photo.url,
  });
  const profile = get<{ display_name: string; avatar_url: string; visibility: string }>(
    "SELECT display_name, avatar_url, visibility FROM profiles WHERE user_id = ?",
    again.user.id,
  );
  assert.equal(profile?.display_name, "Wave3 Profile");
  assert.equal(profile?.avatar_url, photo.url);
  assert.equal(profile?.visibility, "public");
});

test("journeys 6–7: save article bookmark and platform search", () => {
  clearArticleRate(desk.id);
  assignDepartment(admin, { userId: desk.id, section: "news" });
  desk = loadUser(desk.id)!;
  clearArticleRate(desk.id);
  const story = publishDeskArticle(desk, {
    categorySlug: "local-news",
    language: "en",
    title: "Wave3 bookmark clinic hours in Tlhabane",
    excerpt: "Desk publishes a clinic hours note so residents can save and find it.",
    body: "Rustenburg Today desk coverage confirms weekend clinic hours for the Wave 3 save and search journey. Residents can bookmark this note from the suite.",
    imageUrl: "/uploads/wave3-bookmark.jpg",
  });

  assert.equal(toggleBookmark(member, "article", story.id), true);
  const saved = namedBookmarks(member.id);
  assert.ok(saved.some((item) => item.href === `/news/${story.slug}` && /Wave3 bookmark/i.test(item.title)));
  assert.equal(toggleBookmark(member, "article", story.id), false);

  const hits = searchPlatform("Tlhabane clinic Wave3", { locale: "en" });
  assert.ok(
    hits.items.some((item) => item.entityId === story.slug || /Wave3 bookmark/i.test(item.title)),
    "search must surface the published desk article",
  );
});

test("journeys 8–10 + 15: unpaid ticket hold, complimentary view, QR scan, organiser sales", () => {
  const start = new Date(Date.now() + 5 * 86400000).toISOString();
  const created = createEvent(organiser, {
    title: "Wave3 QR night market",
    description: "Organiser event used only for ticket hold, complimentary issue, and QR check-in.",
    category: "community",
    start,
    venue: "Civic square",
  });
  assert.equal(get<{ status: string }>("SELECT status FROM events WHERE id = ?", created.id)?.status, "pending");
  publishEvent(admin, created.id);

  const paidType = addTicketType(organiser, created.id, { name: "General", priceCents: 5000, capacity: 20 });
  const hold = createTicketOrder(buyer, paidType, 1);
  assert.equal(hold.amountCents, 5000);
  assert.ok(listMyUnpaidTicketOrders(buyer.id).some((row) => String(row.id) === hold.id));
  assert.equal(
    get<{ payment_status: string }>("SELECT payment_status FROM ticket_orders WHERE id = ?", hold.id)?.payment_status,
    "unpaid",
  );

  const guestType = addTicketType(organiser, created.id, { name: "Media", priceCents: 0, capacity: 5 });
  const guest = issueComplimentary(organiser, guestType, 1, buyer.email, "Wave3 media guest — not a paid charge");
  assert.equal(guest.codes.length, 1);
  const mine = listMyTickets(buyer.id);
  assert.ok(mine.some((row) => String(row.code) === guest.codes[0] && String(row.status) === "issued"));

  assert.equal(scanTicket(admin, guest.codes[0], created.id).status, "checked_in");
  assert.throws(() => scanTicket(admin, guest.codes[0], created.id), /already checked in/i);

  const report = organiserEventReport(organiser, created.id);
  assert.equal(report.eventId, created.id);
  assert.ok(report.ticketTypes.some((row) => row.ticketType === "Media" && row.soldPaid >= 1 && row.checkedIn >= 1));
  assert.ok(report.unpaidHolds >= 1);
  assert.equal(report.grossPaidCents, 0, "complimentary + unpaid holds must not invent gross paid cents");
});

test("journeys 11–14: organiser role, create event, submit pending, admin approve", () => {
  assert.ok(organiser.roles.includes("event_organiser"));
  const start = new Date(Date.now() + 9 * 86400000).toISOString();
  const created = createEvent(organiser, {
    title: "Wave3 community clean-up approval",
    description: "Organiser submit stays pending until an administrator publishes it for the public list.",
    category: "community",
    start,
    venue: "Tlhabane park",
  });
  assert.equal(get<{ status: string; organiser_id: string }>("SELECT status, organiser_id FROM events WHERE id = ?", created.id)?.status, "pending");
  assert.equal(listEvents().some((row) => String(row.slug) === created.slug), false);
  publishEvent(admin, created.id);
  assert.equal(get<{ status: string }>("SELECT status FROM events WHERE id = ?", created.id)?.status, "published");
  assert.equal(listEvents().some((row) => String(row.slug) === created.slug), true);
});

test("journeys 16–18: property create, approve, viewing request", () => {
  const propertyId = createRecord(agent, "property", {
    title: "Wave3 viewing flat",
    listing_type: "rent",
    property_type: "apartment",
    description: "A test flat used only for the Wave 3 property viewing journey.",
    price_cents: "4500.00",
  });
  assert.throws(() => requestViewing(member, propertyId, "2026-12-18T10:00", "too early"), /not found/i);
  publishRecord(admin, "property", propertyId);
  const viewingId = requestViewing(member, propertyId, "2026-12-18T10:00", "Morning viewing");
  assert.equal(get<{ status: string }>("SELECT status FROM viewing_requests WHERE id = ?", viewingId)?.status, "requested");
  assert.ok(listOwnerViewingRequests(agent.id).some((item) => item.id === viewingId));
  respondToViewingRequest(agent, viewingId, "scheduled");
  assert.equal(get<{ status: string }>("SELECT status FROM viewing_requests WHERE id = ?", viewingId)?.status, "scheduled");
});

test("journeys 19–20: register business and admin verify (owner claim path)", () => {
  const business = registerBusiness(seller, {
    name: "Wave3 Plumbing Co",
    description: "A test plumbing business registered for the Wave 3 directory journey.",
    categorySlug: "salons",
  });
  const pending = get<{ status: string; owner_id: string; verification_status: string }>(
    "SELECT status, owner_id, verification_status FROM businesses WHERE id = ?",
    business.id,
  );
  assert.equal(pending?.owner_id, seller.id);
  assert.equal(pending?.status, "pending");
  assert.equal(pending?.verification_status, "unverified");
  verifyBusiness(admin, business.id, true);
  const live = get<{ status: string; verification_status: string }>(
    "SELECT status, verification_status FROM businesses WHERE id = ?",
    business.id,
  );
  assert.equal(live?.status, "published");
  assert.equal(live?.verification_status, "verified");
});

test("journeys 21–23: publish product, cart, unpaid checkout (never fake paid)", () => {
  const product = createProduct(seller, {
    title: "Wave3 cart lamp",
    description: "A test marketplace listing used only for the unpaid cart checkout journey.",
    priceRands: "40.00",
    condition: "new",
  });
  moderateProduct(admin, product.id, "publish");
  assert.equal(listCart(buyer.id).length, 0);
  addToCart(buyer, product.id, 1);
  assert.equal(listCart(buyer.id).length, 1);
  const order = checkoutCart(buyer, "collection", "Wave3 unpaid cart — do not charge");
  assert.equal(order.paymentStatus, "unpaid");
  assert.equal(
    get<{ payment_status: string }>("SELECT payment_status FROM marketplace_orders WHERE id = ?", order.id)?.payment_status,
    "unpaid",
  );
  assert.equal(listCart(buyer.id).length, 0);
  assert.throws(() => refuseBrowserPayment(), /provider/i);
});

test("journeys 24–25: advertising campaign create + approve stays unpaid / not live", () => {
  const start = new Date().toISOString().slice(0, 10);
  const end = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
  const id = createCampaign(advertiser, {
    productPlacement: "homepage-banner",
    title: "Wave3 unpaid campaign",
    destinationUrl: "https://example.com/wave3-ads",
    start,
    end,
    budgetRands: "150",
    altText: "Wave3 creative",
    mediaUrl: "/brand/banner.svg",
  });
  assert.equal(get<{ payment_status: string }>("SELECT payment_status FROM advertising_campaigns WHERE id = ?", id)?.payment_status, "unpaid");
  assert.ok(listAdvertiserCampaigns(advertiser.id).some((row) => String(row.id) === id && row.payment_status === "unpaid"));
  reviewCampaign(admin, id, true);
  assert.equal(liveCampaigns("homepage-banner").some((row) => String(row.id) === id), false, "approved but unpaid must not go live");
});

test("journeys 26–27: department desk publish and featured editorial approve", () => {
  assignDepartment(admin, { userId: desk.id, section: "news" });
  desk = loadUser(desk.id)!;
  clearArticleRate(desk.id);
  const deskStory = publishDeskArticle(desk, {
    categorySlug: "local-news",
    language: "en",
    title: "Wave3 desk: water advisory for Geelhout park",
    excerpt: "Assigned news desk publishes one advisory for the public list.",
    body: "This Wave 3 journey confirms assign desk → publish → public visibility without inventing editorial stats or paid promotions.",
    imageUrl: "/uploads/wave3-desk.jpg",
  });
  assert.ok(listArticles({ locale: "en" }).items.some((item) => item.slug === deskStory.slug));

  const journalist = account("w3-journalist", ["journalist"]);
  const editor = account("w3-editor", ["editor", "administrator"]);
  clearArticleRate(journalist.id);
  const draft = createArticle(journalist, {
    categorySlug: "local-news",
    language: "en",
    title: "Wave3 featured: Bojanala market reopens",
    excerpt: "Editors feature a local market reopen story after review.",
    body: "Rustenburg Today covered the Bojanala market reopen for the Wave 3 featured-article journey. Stall holders confirmed Saturday hours with the desk.",
    featured: true,
    departmentSlug: "news",
  });
  submitArticle(journalist, draft.id);
  reviewArticle(editor, draft.id, "publish");
  const featured = get<{ is_featured: number; status: string }>("SELECT is_featured, status FROM articles WHERE id = ?", draft.id);
  assert.equal(featured?.status, "published");
  assert.equal(Number(featured?.is_featured), 1);
  assert.ok(listArticles({ locale: "en", featured: true }).items.some((item) => item.slug === draft.slug));
});

test("journey 28: public analytics collect feeds administrator aggregates", () => {
  const before = analyticsSnapshot(admin).pageViews7Days;
  const publicHit = collectPublicAnalytics("page_view", "/en/marketplace", null);
  assert.equal(publicHit.recorded, true);
  const privateHit = collectPublicAnalytics("page_view", "/en/admin", null);
  assert.equal(privateHit.recorded, false);
  const after = analyticsSnapshot(admin);
  assert.equal(after.available, true);
  assert.ok(after.pageViews7Days >= before + 1);
  assert.throws(() => analyticsSnapshot(neighbour), /permission|admin/i);
});
