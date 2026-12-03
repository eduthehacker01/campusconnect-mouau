export default function robots() {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/dashboard", "/dashboard/", "/auth/", "/reset-password", "/api/"],
      },
    ],
    sitemap: "https://campusconnect-mouau.vercel.app/sitemap.xml",
  };
}
