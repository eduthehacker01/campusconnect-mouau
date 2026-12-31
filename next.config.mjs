const CANONICAL_SITE_URL = "https://www.mouauconnect.com";

const securityHeaders = [
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(self)" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-DNS-Prefetch-Control", value: "on" },
];

const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  compress: true,
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/:path((?!api/|auth/).*)",
        has: [{ type: "host", value: "campusconnect-mouau.vercel.app" }],
        destination: `${CANONICAL_SITE_URL}/:path`,
        permanent: true,
      },
      {
        source: "/:path((?!api/|auth/).*)",
        has: [{ type: "host", value: "mouauconnect.com" }],
        destination: `${CANONICAL_SITE_URL}/:path`,
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
