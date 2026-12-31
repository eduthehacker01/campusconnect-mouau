export default function robots() {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/dashboard",
          "/dashboard/",
          "/admin-portal",
          "/admin-portal/",
          "/auth/",
          "/reset-password",
          "/api/",
        ],
      },
    ],
    sitemap: `${
      (process.env.NEXT_PUBLIC_SITE_URL || "https://www.mouauconnect.com").replace(/\/$/, "")
    }/sitemap.xml`,
  };
}
