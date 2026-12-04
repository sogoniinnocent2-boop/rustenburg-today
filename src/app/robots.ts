import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const site = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.rustenburgtoday.co.za").replace(/\/$/, "");
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/admin",
          "/admin/",
          "/*/admin",
          "/*/admin/",
          "/my",
          "/my/",
          "/*/my",
          "/*/my/",
          "/account",
          "/account/",
          "/*/account",
          "/*/account/",
          "/department",
          "/department/",
          "/*/department",
          "/*/department/",
          "/desk",
          "/desk/",
          "/*/desk",
          "/*/desk/",
          "/auth/",
          "/*/auth/",
          "/safetrack",
          "/safetrack/",
          "/*/safetrack",
          "/*/safetrack/",
          "/payments/",
          "/*/payments/",
        ],
      },
    ],
    sitemap: `${site}/sitemap.xml`,
    host: site,
  };
}
