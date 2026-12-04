import { readFileSync } from "node:fs";
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { hmacHex } from "@/server/crypto";
import { loginAccount, userFromCookie } from "@/server/auth";
import { listNotifications } from "@/server/alerts";
import { briefingRss } from "@/server/engage";
import { eligiblePopup, markPopupShown, recordAdEvent } from "@/server/commerce";
import { deskStoryReportCsv } from "@/server/departments";
import { ensureReady } from "@/server/init";
import { cancelPlan, subscribe } from "@/server/commercial";
import {
  applyPaymentWebhook,
  applyPaystackWebhook,
  initializePaystackPayment,
  listUserPayments,
  paymentProviderStatus,
  resolvePayable,
  type PaymentReferenceType,
} from "@/server/payments";
import { searchPlatform, searchSuggest } from "@/server/search";
import { readUpload } from "@/server/uploads";
import { get } from "@/server/db";
import { AppError } from "@/server/errors";
import { latestPoint, mySafety, raiseSos, recordPoint, startSharing } from "@/server/safetrack";
import { collectPublicAnalytics, rateLimit } from "@/server/store";

export const runtime = "nodejs";

function json(data: unknown, status = 200) {
  return NextResponse.json({ ok: status < 400, data }, { status });
}

function fail(message: string, status: number) {
  return NextResponse.json({ ok: false, error: { message } }, { status });
}

const weatherWords: Record<number, string> = {
  0: "Clear", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast", 45: "Fog", 48: "Fog",
  51: "Light drizzle", 53: "Drizzle", 55: "Dense drizzle", 61: "Slight rain", 63: "Rain", 65: "Heavy rain",
  71: "Slight snow", 73: "Snow", 75: "Heavy snow", 80: "Rain showers", 81: "Rain showers", 82: "Violent rain showers",
  95: "Thunderstorm", 96: "Thunderstorm with hail", 99: "Thunderstorm with hail",
};

async function weatherReport(url: URL) {
  const lat = Number(url.searchParams.get("lat"));
  const lon = Number(url.searchParams.get("lon"));
  const name = (url.searchParams.get("name") || "Selected place").slice(0, 120);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return fail("That place has no coordinates", 400);
  const upstream = new URL("https://api.open-meteo.com/v1/forecast");
  upstream.searchParams.set("latitude", String(lat));
  upstream.searchParams.set("longitude", String(lon));
  upstream.searchParams.set("current", "temperature_2m,apparent_temperature,weather_code,wind_speed_10m");
  upstream.searchParams.set("hourly", "temperature_2m,precipitation_probability");
  upstream.searchParams.set("daily", "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max");
  upstream.searchParams.set("timezone", "Africa/Johannesburg");
  upstream.searchParams.set("forecast_days", "4");
  let payload: {
    current?: { temperature_2m?: number; apparent_temperature?: number; weather_code?: number; wind_speed_10m?: number };
    hourly?: { time?: string[]; temperature_2m?: number[]; precipitation_probability?: number[] };
    daily?: { time?: string[]; temperature_2m_max?: number[]; temperature_2m_min?: number[]; precipitation_probability_max?: number[] };
  };
  try {
    const response = await fetch(upstream, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) return fail("Weather is unavailable", 502);
    payload = await response.json();
  } catch {
    return fail("Weather is unavailable", 502);
  }
  const current = payload.current;
  if (typeof current?.temperature_2m !== "number") return fail("Weather is unavailable", 502);
  const now = Date.now();
  const hourIndex = (payload.hourly?.time || []).findIndex((time) => Date.parse(time) >= now - 30 * 60 * 1000);
  const hours = (payload.hourly?.time || []).flatMap((time, index) => {
    const temperature = payload.hourly?.temperature_2m?.[index];
    if (typeof temperature !== "number" || Date.parse(time) < now - 30 * 60 * 1000) return [];
    return [{ time: time.slice(11, 16), temperature }];
  }).slice(0, 6);
  const days = (payload.daily?.time || []).flatMap((time, index) => {
    const high = payload.daily?.temperature_2m_max?.[index];
    const low = payload.daily?.temperature_2m_min?.[index];
    if (typeof high !== "number" || typeof low !== "number") return [];
    return [{ day: time.slice(5), high, low }];
  });
  return NextResponse.json({
    ok: true,
    data: {
      place: name,
      temperature: current.temperature_2m,
      feelsLike: typeof current.apparent_temperature === "number" ? current.apparent_temperature : null,
      condition: weatherWords[current.weather_code ?? -1] || "Conditions from the forecast",
      wind: typeof current.wind_speed_10m === "number" ? current.wind_speed_10m : null,
      high: typeof payload.daily?.temperature_2m_max?.[0] === "number" ? payload.daily.temperature_2m_max[0] : null,
      low: typeof payload.daily?.temperature_2m_min?.[0] === "number" ? payload.daily.temperature_2m_min[0] : null,
      rain: hourIndex >= 0 && typeof payload.hourly?.precipitation_probability?.[hourIndex] === "number" ? payload.hourly.precipitation_probability[hourIndex] : null,
      hours,
      days,
      fetchedAt: new Date().toISOString(),
      source: "Open-Meteo",
    },
  }, { headers: { "Cache-Control": "public, max-age=600" } });
}

function originAllowed(request: Request): boolean {
  if (request.method === "GET" || request.method === "HEAD") return true;
  const url = new URL(request.url);
  if (url.pathname === "/api/v1/payments/webhook" || url.pathname === "/api/v1/payments/webhook/paystack") return true;
  // JSON login is used by staging E2E / API clients without a browser Origin.
  if (url.pathname === "/api/v1/auth/login") return true;
  // sendBeacon often omits Origin; allow only the privacy collect path when same-site hints match.
  if (url.pathname === "/api/v1/analytics/collect") {
    const site = request.headers.get("sec-fetch-site");
    if (site === "same-origin" || site === "same-site" || site === "none") return true;
  }
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  return new URL(origin).host === host;
}

/** Public site origin for redirects — Railway proxies make request.url look like localhost. */
function publicSiteOrigin(request: Request): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  if (configured && /^https?:\/\//i.test(configured)) return configured;
  const forwardedHost = (request.headers.get("x-forwarded-host") || "").split(",")[0]?.trim();
  const host = forwardedHost || request.headers.get("host") || new URL(request.url).host;
  const protoHeader = (request.headers.get("x-forwarded-proto") || "").split(",")[0]?.trim();
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
  const proto = protoHeader || (local ? "http" : "https");
  return `${proto}://${host}`;
}

export async function GET(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  ensureReady();
  const url = new URL(request.url);
  const key = path.join("/");
  if (key === "briefing.xml") {
    const origin = `${url.protocol}//${url.host}`;
    return new NextResponse(briefingRss(origin), { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=300" } });
  }
  if (key === "weather") return weatherReport(url);
  if (key === "health") {
    const users = get<{ count: number }>("SELECT COUNT(*) as count FROM users");
    const usersActive = get<{ count: number }>("SELECT COUNT(*) as count FROM users WHERE status = 'active'");
    return json({
      service: "rustenburg-today",
      database: "ok",
      users: users?.count ?? 0,
      usersActive: usersActive?.count ?? 0,
    });
  }
  if (key === "payments/callback") {
    // Paystack redirects browsers here with ?reference= / ?trxref= (GET).
    // Prefer public site URL / forwarded host — Railway internal request.url is localhost.
    const locale = (url.searchParams.get("locale") || "en").slice(0, 8);
    const publicBase = publicSiteOrigin(request);
    const target = new URL(`/${locale}/payments/return`, publicBase);
    url.searchParams.forEach((value, name) => {
      if (name !== "locale") target.searchParams.set(name, value);
    });
    return NextResponse.redirect(target, 303);
  }
  if (key === "payments/provider-status") {
    // Safe boolean status only — never returns secret values.
    return json(paymentProviderStatus());
  }
  if (key === "payments/mine") {
    const user = userFromCookie(cookieOf(request));
    if (!user) return fail("Sign in required", 401);
    return json(listUserPayments(user.id));
  }
  if (key === "search/suggest") return json(searchSuggest(url.searchParams.get("q") || ""));
  if (key === "search") {
    const result = searchPlatform(url.searchParams.get("q") || "", { locale: url.searchParams.get("locale") || "en", page: Number(url.searchParams.get("page") || 1) });
    return json(result);
  }
  if (key === "notifications") {
    const user = userFromCookie(cookieOf(request));
    if (!user) return fail("Sign in required", 401);
    return json(listNotifications(user.id));
  }
  if (key === "desk/report") {
    const user = userFromCookie(cookieOf(request));
    if (!user) return fail("Sign in required", 401);
    const section = (url.searchParams.get("section") || "").trim().toLowerCase();
    if (!section) return fail("Choose a department", 400);
    try {
      const csv = deskStoryReportCsv(user, section);
      const stamp = new Date().toISOString().slice(0, 10);
      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="desk-${section}-story-report-${stamp}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    } catch (error) {
      const status = error instanceof AppError ? error.status : 400;
      return fail(error instanceof Error ? error.message : "Report unavailable", status);
    }
  }
  if (path[0] === "media" && path[1]) {
    const file = readUpload(path[1]);
    if (!file || file.public !== 1) return fail("File not found", 404);
    const bytes = readFileSync(file.absolute);
    return new NextResponse(bytes, { headers: { "Content-Type": file.mime, "Cache-Control": "public, max-age=3600", "X-Content-Type-Options": "nosniff" } });
  }
  if (path[0] === "ads" && path[1] === "popup" && !path[2]) {
    const viewer = ensureViewer(request);
    const consent = url.searchParams.get("consent") === "yes";
    const campaign = eligiblePopup(viewer.key, consent);
    const response = json({ campaign });
    if (viewer.fresh) response.cookies.set("rt_viewer", viewer.key, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 31536000 });
    return response;
  }
  if (path[0] === "ads" && path[2] === "click") {
    try {
      const viewer = ensureViewer(request);
      const result = recordAdEvent(path[1], "click", { viewerKey: viewer.key });
      if (!result.destination) return fail("This campaign has no destination", 404);
      const response = NextResponse.redirect(result.destination);
      if (viewer.fresh) response.cookies.set("rt_viewer", viewer.key, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 31536000 });
      return response;
    } catch (error) {
      return fail(error instanceof Error ? error.message : "Not found", 404);
    }
  }
  if (path[0] === "safetrack") {
    const user = userFromCookie(cookieOf(request));
    if (!user) return fail("Sign in required", 401);
    try {
      if (path[1] === "me") {
        const safety = mySafety(user);
        return json({ households: safety.households, grants: safety.grants.map((item) => ({ id: item.id, person: item.display_name, permission: item.permission, status: item.status })), contacts: safety.contacts.map((item) => ({ person: item.display_name })) });
      }
      if (path[1] === "location" && path[2]) return json(latestPoint(user, path[2]));
    } catch (error) {
      const status = error instanceof AppError ? error.status : 400;
      return fail(error instanceof Error ? error.message : "Request failed", status);
    }
    return fail("Not found", 404);
  }
  return fail("Not found", 404);
}

export async function POST(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  if (!originAllowed(request)) return fail("Cross-origin request blocked", 403);
  ensureReady();
  const key = path.join("/");
  if (key === "payments/webhook" || key === "payments/webhook/paystack") {
    // Exact raw body — never re-serialize JSON before HMAC verification.
    const body = await request.text();
    const paystackSignature =
      request.headers.get("paystack-signature") || request.headers.get("Paystack-Signature");
    const legacyPaystackSignature =
      request.headers.get("x-paystack-signature") || request.headers.get("X-Paystack-Signature");
    const sandboxSignature = request.headers.get("x-payment-signature");
    try {
      if (key === "payments/webhook/paystack" || paystackSignature || legacyPaystackSignature) {
        const result = applyPaystackWebhook(body, {
          paystackSignature,
          legacySignature: legacyPaystackSignature,
        });
        return json(result, result.status === "ignored" ? 200 : 200);
      }
      const result = applyPaymentWebhook(body, sandboxSignature);
      return json(result);
    } catch (error) {
      const status =
        typeof error === "object" && error && "status" in error ? Number((error as { status: number }).status) : 400;
      return fail(error instanceof Error ? error.message : "Payment rejected", status);
    }
  }
  if (key === "auth/login") {
    try {
      const body = (await request.json().catch(() => ({}))) as { email?: string; password?: string };
      const result = loginAccount(String(body.email || ""), String(body.password || ""), {
        ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "api",
        userAgent: request.headers.get("user-agent") || undefined,
      });
      const response = json({
        id: result.user.id,
        email: result.user.email,
        displayName: result.user.displayName,
        roles: result.user.roles,
      });
      response.cookies.set("rt_session", result.cookie, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 14 * 24 * 60 * 60,
      });
      return response;
    } catch (error) {
      const status = error instanceof AppError ? error.status : 400;
      return fail(error instanceof Error ? error.message : "Sign in failed", status);
    }
  }
  if (key === "plans/subscribe") {
    const user = userFromCookie(cookieOf(request));
    if (!user) return fail("Sign in required", 401);
    try {
      const body = (await request.json().catch(() => ({}))) as { plan?: string; interval?: string };
      const interval = body.interval === "annual" ? "annual" : "monthly";
      const result = subscribe(user, String(body.plan || ""), interval);
      return json(result);
    } catch (error) {
      const status = error instanceof AppError ? error.status : 400;
      return fail(error instanceof Error ? error.message : "Subscribe failed", status);
    }
  }
  if (key === "plans/cancel") {
    const user = userFromCookie(cookieOf(request));
    if (!user) return fail("Sign in required", 401);
    try {
      cancelPlan(user);
      return json({ cancelled: true });
    } catch (error) {
      const status = error instanceof AppError ? error.status : 400;
      return fail(error instanceof Error ? error.message : "Cancel failed", status);
    }
  }
  if (key === "payments/initialize") {
    const user = userFromCookie(cookieOf(request));
    if (!user) return fail("Sign in required", 401);
    try {
      const body = (await request.json().catch(() => ({}))) as {
        reference_type?: string;
        reference_id?: string;
        callback_url?: string;
      };
      const referenceType = body.reference_type as PaymentReferenceType;
      const referenceId = String(body.reference_id || "");
      if (!["order", "course", "campaign", "ticket", "subscription"].includes(referenceType)) {
        return fail("Choose a valid reference_type", 400);
      }
      if (!/^[0-9a-f-]{36}$/i.test(referenceId)) return fail("Choose a valid reference_id", 400);
      const payable = resolvePayable(referenceType, referenceId, user.id);
      const siteOrigin = publicSiteOrigin(request);
      const callbackUrl =
        typeof body.callback_url === "string" && body.callback_url.trim()
          ? body.callback_url.trim()
          : `${siteOrigin}/api/v1/payments/callback?locale=en`;
      const result = await initializePaystackPayment({
        email: user.email,
        amountCents: payable.amountCents,
        referenceType,
        referenceId,
        userId: user.id,
        callbackUrl,
      });
      return json(result);
    } catch (error) {
      const status = error instanceof AppError ? error.status : 400;
      return fail(error instanceof Error ? error.message : "Payment initialize failed", status);
    }
  }
  if (key === "orders/pay" || key.endsWith("/pay")) return fail("Payments are confirmed only by the payment provider", 403);
  if (key === "analytics/collect") {
    try {
      const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
      rateLimit(`analytics-collect:${ip}`, 120, 60 * 60 * 1000);
      const body = (await request.json().catch(() => ({}))) as { event?: string; path?: string };
      const user = userFromCookie(cookieOf(request));
      const saved = collectPublicAnalytics(String(body.event || "page_view"), body.path, user?.id ?? null);
      return json({ recorded: saved.recorded, event: saved.event, path: saved.path });
    } catch (error) {
      const status = error instanceof AppError ? error.status : 400;
      return fail(error instanceof Error ? error.message : "Analytics collect failed", status);
    }
  }
  if (path[0] === "ads" && path[2] === "impression") {
    try {
      const body = await request.json().catch(() => ({} as { viewable?: boolean }));
      const viewer = ensureViewer(request);
      const result = recordAdEvent(path[1], "impression", { viewerKey: viewer.key, viewable: body.viewable === true });
      const response = json(result);
      if (viewer.fresh) response.cookies.set("rt_viewer", viewer.key, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 31536000 });
      return response;
    } catch (error) {
      return fail(error instanceof Error ? error.message : "Not found", 404);
    }
  }
  if (path[0] === "ads" && path[1] === "popup" && path[2] === "shown") {
    const body = await request.json().catch(() => ({} as { id?: string }));
    const viewer = ensureViewer(request);
    if (body.id) markPopupShown(body.id, viewer.key);
    const response = json({ saved: true });
    if (viewer.fresh) response.cookies.set("rt_viewer", viewer.key, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 31536000 });
    return response;
  }
  if (path[0] === "safetrack") {
    const user = userFromCookie(cookieOf(request));
    if (!user) return fail("Sign in required", 401);
    const body = await request.json().catch(() => ({} as Record<string, unknown>));
    try {
      if (path[1] === "sos") {
        const result = raiseSos(user, String(body.idempotencyKey || ""), typeof body.note === "string" ? body.note : undefined);
        return json({ ...result, emergencyServicesContacted: false });
      }
      if (path[1] === "location" && path[2] === "session") return json({ sessionId: startSharing(user) });
      if (path[1] === "location" && path[2] === "point") {
        return json({
          id: recordPoint(user, String(body.sessionId || ""), {
            latitude: Number(body.latitude),
            longitude: Number(body.longitude),
            accuracyM: Number(body.accuracyM),
            capturedAt: String(body.capturedAt || ""),
          }),
        });
      }
    } catch (error) {
      const status = error instanceof AppError ? error.status : 400;
      return fail(error instanceof Error ? error.message : "Request failed", status);
    }
    return fail("Not found", 404);
  }
  return fail("Not found", 404);
}

function cookieOf(request: Request): string | null {
  const raw = request.headers.get("cookie") || "";
  const match = raw.split(";").map((part) => part.trim()).find((part) => part.startsWith("rt_session="));
  return match ? decodeURIComponent(match.slice("rt_session=".length)) : null;
}

function ensureViewer(request: Request): { key: string; fresh: boolean } {
  const raw = request.headers.get("cookie") || "";
  const match = raw.split(";").map((part) => part.trim()).find((part) => part.startsWith("rt_viewer="));
  if (match) return { key: decodeURIComponent(match.slice("rt_viewer=".length)).slice(0, 80), fresh: false };
  return { key: crypto.randomUUID(), fresh: true };
}

void timingSafeEqual;
void hmacHex;
