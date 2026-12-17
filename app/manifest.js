export default function manifest() {
  return {
    id: "/",
    name: "MOUAU Connect",
    short_name: "MOUAU Connect",
    description:
      "Connecting People. Creating Opportunities. Building Communities around MOUAU and Umudike.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#060c07",
    theme_color: "#1D9D21",
    categories: ["education", "social", "shopping", "lifestyle"],
    prefer_related_applications: false,
    related_applications: [
      {
        platform: "webapp",
        url: "https://campusconnect-mouau.vercel.app/manifest.webmanifest",
      },
    ],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
