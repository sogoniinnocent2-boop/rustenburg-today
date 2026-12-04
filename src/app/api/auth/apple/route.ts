import { NextResponse, type NextRequest } from "next/server";
import { appleConfigured, appleStartUrl } from "@/server/apple";
import { randomToken } from "@/server/crypto";
import { publicSiteUrl } from "@/server/oauth";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const locale = request.nextUrl.searchParams.get("locale") || "en";
  const safe = locale === "af" || locale === "tn" ? locale : "en";
  if (!appleConfigured()) {
    return NextResponse.redirect(
      publicSiteUrl(request, `/${safe}/auth/sign-in?error=${encodeURIComponent("Apple sign-in is not configured")}`),
    );
  }
  const state = randomToken(18);
  const response = NextResponse.redirect(appleStartUrl(safe, state));
  // Apple uses response_mode=form_post (cross-site POST). SameSite=Lax would drop the state cookie.
  response.cookies.set("rt_apple_state", state, {
    httpOnly: true,
    sameSite: "none",
    secure: true,
    path: "/",
    maxAge: 600,
  });
  return response;
}
