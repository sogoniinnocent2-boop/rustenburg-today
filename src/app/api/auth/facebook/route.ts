import { NextResponse, type NextRequest } from "next/server";
import { randomToken } from "@/server/crypto";
import { facebookConfigured, facebookStartUrl } from "@/server/facebook";
import { publicSiteUrl } from "@/server/oauth";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const locale = request.nextUrl.searchParams.get("locale") || "en";
  const safe = locale === "af" || locale === "tn" ? locale : "en";
  if (!facebookConfigured()) {
    return NextResponse.redirect(
      publicSiteUrl(request, `/${safe}/auth/sign-in?error=${encodeURIComponent("Facebook sign-in is not configured")}`),
    );
  }
  const state = randomToken(18);
  const response = NextResponse.redirect(facebookStartUrl(safe, state));
  response.cookies.set("rt_facebook_state", state, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 600 });
  return response;
}
