import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { before, test } from "node:test";
import { NextRequest } from "next/server";
import { GET as aiGet } from "../src/app/api/v1/ai/route";
import { GET as appleStart } from "../src/app/api/auth/apple/route";
import { GET as facebookStart } from "../src/app/api/auth/facebook/route";
import { GET as googleStart } from "../src/app/api/auth/google/route";
import { GET as googleCallback } from "../src/app/api/auth/google/callback/route";
import { appleConfigured, readAppleIdentity, signEs256Jwt } from "../src/server/apple";
import { loadUser, registerAccount, verifyEmail } from "../src/server/auth";
import { get } from "../src/server/db";
import { facebookConfigured } from "../src/server/facebook";
import { googleConfigured } from "../src/server/google";
import { useTestDatabase } from "../src/server/init";
import {
  acceptOAuthProfile,
  beginOAuthLink,
  completeOAuthLink,
  completeOAuthProfile,
  listOAuthProviders,
  parseOAuthCallbackState,
  publicSiteOrigin,
  unlinkOAuthProvider,
} from "../src/server/oauth";
import { aiStatus } from "../src/server/ai";
import { AppError } from "../src/server/errors";

before(() => {
  useTestDatabase(fs.mkdtempSync(path.join(os.tmpdir(), "rt-oauth-")));
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
  delete process.env.APPLE_CLIENT_ID;
  delete process.env.APPLE_TEAM_ID;
  delete process.env.APPLE_KEY_ID;
  delete process.env.APPLE_PRIVATE_KEY;
  delete process.env.FACEBOOK_APP_ID;
  delete process.env.FACEBOOK_APP_SECRET;
  delete process.env.AI_PROVIDER;
  delete process.env.AI_API_KEY;
});

test("google apple and facebook stay closed and hide when unconfigured", async () => {
  assert.equal(googleConfigured(), false);
  assert.equal(appleConfigured(), false);
  assert.equal(facebookConfigured(), false);
  const google = await googleStart(new NextRequest("http://127.0.0.1:3000/api/auth/google?locale=en"));
  const apple = await appleStart(new NextRequest("http://127.0.0.1:3000/api/auth/apple?locale=en"));
  const facebook = await facebookStart(new NextRequest("http://127.0.0.1:3000/api/auth/facebook?locale=tn"));
  assert.equal(google.status, 307);
  assert.match(decodeURIComponent(google.headers.get("location") || ""), /Google sign-in is not configured/);
  assert.equal(apple.status, 307);
  assert.match(decodeURIComponent(apple.headers.get("location") || ""), /Apple sign-in is not configured/);
  assert.equal(facebook.status, 307);
  assert.match(facebook.headers.get("location") || "", /\/tn\/auth\/sign-in/);
  assert.match(decodeURIComponent(facebook.headers.get("location") || ""), /Facebook sign-in is not configured/);
});

test("OAuth not-configured redirects prefer NEXT_PUBLIC_SITE_URL over proxy localhost", async () => {
  const previous = process.env.NEXT_PUBLIC_SITE_URL;
  process.env.NEXT_PUBLIC_SITE_URL = "https://www.rustenburgtoday.co.za";
  try {
    const proxyRequest = new Request("http://localhost:8080/api/auth/google?locale=en");
    assert.equal(publicSiteOrigin(proxyRequest), "https://www.rustenburgtoday.co.za");
    const google = await googleStart(new NextRequest("http://localhost:8080/api/auth/google?locale=en"));
    const location = google.headers.get("location") || "";
    assert.equal(google.status, 307);
    assert.match(location, /^https:\/\/www\.rustenburgtoday\.co\.za\/en\/auth\/sign-in/);
    assert.doesNotMatch(location, /localhost:8080/);
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = previous;
  }
});

test("OAuth callback state parsing rejects blank multi-dot and mismatched cookie nonce", async () => {
  assert.equal(parseOAuthCallbackState(""), null);
  assert.equal(parseOAuthCallbackState("en"), null);
  assert.equal(parseOAuthCallbackState("en."), null);
  assert.equal(parseOAuthCallbackState(".nonce"), null);
  assert.equal(parseOAuthCallbackState("en.bad.extra"), null);
  assert.deepEqual(parseOAuthCallbackState("tn.abc123"), { locale: "tn", nonce: "abc123" });
  assert.deepEqual(parseOAuthCallbackState("xx.onlynonce"), { locale: "en", nonce: "onlynonce" });

  const mismatched = await googleCallback(
    new NextRequest("http://127.0.0.1:3000/api/auth/google/callback?state=en.forged&code=x", {
      headers: { cookie: "rt_google_state=real-nonce" },
    }),
  );
  assert.equal(mismatched.status, 307);
  assert.match(decodeURIComponent(mismatched.headers.get("location") || ""), /expired/i);
});

test("an Apple identity token is accepted only with a matching signature", () => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  const jwk = publicKey.export({ format: "jwk" }) as JsonWebKey & { kid?: string };
  jwk.kid = "test-key";
  const token = signEs256Jwt(
    { alg: "ES256", kid: "test-key" },
    { iss: "https://appleid.apple.com", aud: "today.rustenburg.test", exp: Math.floor(Date.now() / 1000) + 300, sub: "apple-subject", email: "Ada@Example.com", email_verified: true },
    pem,
  );
  const identity = readAppleIdentity(token, [jwk], "today.rustenburg.test");
  assert.equal(identity.email, "ada@example.com");
  assert.equal(identity.emailVerified, true);
  const returning = signEs256Jwt(
    { alg: "ES256", kid: "test-key" },
    { iss: "https://appleid.apple.com", aud: "today.rustenburg.test", exp: Math.floor(Date.now() / 1000) + 300, sub: "apple-subject" },
    pem,
  );
  const returningIdentity = readAppleIdentity(returning, [jwk], "today.rustenburg.test");
  assert.equal(returningIdentity.sub, "apple-subject");
  assert.equal(returningIdentity.email, null);
  assert.equal(returningIdentity.emailVerified, false);
  const tampered = `${token.slice(0, -2)}${token.endsWith("a") ? "bb" : "aa"}`;
  assert.throws(() => readAppleIdentity(tampered, [jwk], "today.rustenburg.test"), /valid identity/);
});

test("Apple can be linked after password confirmation", () => {
  const email = `apple-link-${Math.random().toString(16).slice(2)}@example.com`;
  const registered = registerAccount({
    email,
    password: "password123",
    displayName: "Apple Linker",
    dateOfBirth: "1991-03-03",
    acceptedTerms: true,
    guardianConsent: false,
    locale: "en",
    ip: email,
  });
  const user = verifyEmail(registered.verifyToken);
  const ticket = beginOAuthLink(user, "password123", "apple");
  completeOAuthLink(ticket, "apple", { sub: `apple-${email}`, email, emailVerified: true, name: "Apple Linker" });
  assert.deepEqual(listOAuthProviders(user.id), ["apple"]);
});

test("Apple returning subject without email reopens the same account", () => {
  const sub = `apple-return-${Date.now()}`;
  const first = acceptOAuthProfile("apple", { sub, email: `first-${sub}@example.com`, emailVerified: true, name: "Return User" }, "en");
  assert.equal(first.next, "profile");
  const again = acceptOAuthProfile("apple", { sub, email: null, emailVerified: false, name: "Return User" }, "en");
  assert.equal(again.next, "profile");
  assert.equal(get<{ count: number }>("SELECT COUNT(*) as count FROM oauth_identities WHERE provider = 'apple' AND subject = ?", sub)?.count, 1);
});

test("matching emails do not silently merge OAuth accounts", () => {
  const email = `oauth-${Math.random().toString(16).slice(2)}@example.com`;
  const apple = acceptOAuthProfile("apple", { sub: `apple-${email}`, email, emailVerified: true, name: "Ada Resident" }, "en");
  assert.equal(apple.next, "profile");
  assert.throws(
    () => acceptOAuthProfile("facebook", { sub: `facebook-${email}`, email, emailVerified: true, name: "Ada Resident" }, "en"),
    (error: unknown) => error instanceof AppError && error.status === 409,
  );
  assert.equal(get<{ count: number }>("SELECT COUNT(*) as count FROM users WHERE email = ?", email)?.count, 1);
  assert.throws(() => acceptOAuthProfile("facebook", { sub: "no-mail", email: "plain@example.com", emailVerified: false, name: "No" }, "en"), /verified/);
});

test("facebook without email creates a pending placeholder account", () => {
  const result = acceptOAuthProfile("facebook", { sub: `fb-no-mail-${Date.now()}`, email: null, emailVerified: false, name: "Local Resident" }, "en");
  assert.equal(result.next, "profile");
  const userId = get<{ user_id: string }>("SELECT user_id FROM oauth_identities WHERE provider = 'facebook' ORDER BY created_at DESC LIMIT 1")?.user_id;
  assert.ok(userId);
  const email = get<{ email: string }>("SELECT email FROM users WHERE id = ?", userId!)?.email || "";
  assert.match(email, /@oauth\.pending\.local$/);
  const user = loadUser(userId!);
  assert.ok(user);
  completeOAuthProfile(user!, "1990-05-01", true, false, `finished-${Date.now()}@example.com`);
  const active = loadUser(userId!);
  assert.equal(active?.status, "active");
  assert.ok(active?.email && !active.email.endsWith("@oauth.pending.local"));
});

test("password-confirmed linking attaches a provider without creating a second user", () => {
  const email = `link-${Math.random().toString(16).slice(2)}@example.com`;
  const registered = registerAccount({
    email,
    password: "password123",
    displayName: "Link Tester",
    dateOfBirth: "1992-04-04",
    acceptedTerms: true,
    guardianConsent: false,
    locale: "en",
    ip: email,
  });
  const user = verifyEmail(registered.verifyToken);
  const ticket = beginOAuthLink(user, "password123", "google");
  completeOAuthLink(ticket, "google", { sub: `google-${email}`, email, emailVerified: true, name: "Link Tester" });
  assert.deepEqual(listOAuthProviders(user.id), ["google"]);
  unlinkOAuthProvider(user, "google");
  assert.deepEqual(listOAuthProviders(user.id), []);
});

test("the AI route stays unavailable", async () => {
  assert.equal(aiStatus().connected, false);
  const response = aiGet();
  assert.equal(response.status, 503);
  const body = (await response.json()) as { connected: boolean };
  assert.equal(body.connected, false);
});
