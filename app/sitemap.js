const BASE_URL = "https://campusconnect-mouau.vercel.app";

const PUBLIC_ROUTES = [
  "",
  "/marketplace",
  "/jobs",
  "/events",
  "/people",
  "/communities",
  "/services",
  "/accommodation",
  "/opportunities",
  "/bloggers",
  "/lost-and-found",
  "/food-and-businesses",
  "/dating",
  "/search",
];

export default function sitemap() {
  const now = new Date();
  return PUBLIC_ROUTES.map((route) => ({
    url: `${BASE_URL}${route}`,
    lastModified: now,
    changeFrequency: route === "" ? "daily" : "weekly",
    priority: route === "" ? 1.0 : 0.8,
  }));
}
