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
    sitemap: "https://campusconnect-mouau.vercel.app/sitemap.xml",
  };
}
