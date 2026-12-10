const CACHE_NAME = "mouau-connect-v3";
const STATIC_ASSETS = [
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
  "/mouau-admin-block.jpg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
        )
      )
  );
  self.clients.claim();
});

// Display server-sent Web Push alerts even when no app page is open.
self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data?.json() || {};
  } catch {
    payload = { title: "MOUAU Connect", body: event.data?.text() || "You have a new notification." };
  }

  const title = payload.title || "MOUAU Connect";
  const href = typeof payload.href === "string" && payload.href.startsWith("/") && !payload.href.startsWith("//")
    ? payload.href
    : "/dashboard";
  const isIncomingCall = payload.kind === "incoming_call";
  const isCallAlert = isIncomingCall || payload.kind === "missed_call";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: payload.body || "You have a new notification.",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: payload.tag || (payload.id ? `mouau-${payload.id}` : undefined),
      renotify: isCallAlert,
      requireInteraction: isIncomingCall,
      vibrate: isIncomingCall ? [300, 150, 300, 150, 300] : isCallAlert ? [200, 100, 200] : undefined,
      data: { href },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawHref = event.notification.data?.href || "/dashboard";
  const href = rawHref.startsWith("/") && !rawHref.startsWith("//") ? rawHref : "/dashboard";
  const destination = new URL(href, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      const existing = clients.find((client) => client.url.startsWith(self.location.origin));
      if (existing) {
        existing.navigate(destination);
        return existing.focus();
      }
      return self.clients.openWindow(destination);
    })
  );
});

// Network-first strategy so users always get fresh listings, messages & auth state
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/_next/")) return;

  // Cache-first only for static app icons/images
  if (url.pathname.startsWith("/icons/") || url.pathname === "/mouau-admin-block.jpg") {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request))
    );
    return;
  }

  // Only intercept top-level document navigations for offline fallback;
  // let client RSC router & API requests hit network directly without SW overhead.
  if (request.mode !== "navigate" || url.searchParams.has("_rsc")) {
    return;
  }

  event.respondWith(
    fetch(request).catch(() =>
      caches.match(request).then((cached) => cached || Response.error())
    )
  );
});
