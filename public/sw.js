const CACHE_NAME = "mouau-connect-v5";
const STATIC_ASSETS = [
  "/icons/Mouau%20Connect.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
  "/favicon.ico",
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
  const isCancelledCall = payload.kind === "cancelled_call";
  const isCallAlert = isIncomingCall || payload.kind === "missed_call" || isCancelledCall;
  const tag = payload.tag || (payload.id ? `mouau-${payload.id}` : undefined);

  event.waitUntil(
    (async () => {
      if (isCancelledCall && tag) {
        try {
          const existing = await self.registration.getNotifications({ tag });
          existing.forEach((n) => n.close());
        } catch {}
      }

      const options = {
        body: payload.body || "You have a new notification.",
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        tag,
        renotify: isCallAlert,
        requireInteraction: isIncomingCall,
        vibrate: isIncomingCall
          ? [400, 150, 400, 150, 400, 150, 400]
          : isCallAlert
          ? [200, 100, 200]
          : undefined,
        data: {
          href,
          kind: payload.kind || "notification",
          callerId: payload.callerId || null,
          video: Boolean(payload.video),
        },
      };

      if (isIncomingCall) {
        options.actions = [
          { action: "answer", title: "Answer" },
          { action: "decline", title: "Decline" },
        ];
      }

      await self.registration.showNotification(title, options);
    })()
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const action = event.action || "open";
  const rawHref = data.href || "/dashboard";
  const href = rawHref.startsWith("/") && !rawHref.startsWith("//") ? rawHref : "/dashboard";
  const isIncomingCall = data.kind === "incoming_call";

  let targetUrl = new URL(href, self.location.origin);
  if (isIncomingCall && action === "decline") {
    targetUrl.searchParams.set("callAction", "decline");
  } else if (isIncomingCall && action === "answer") {
    targetUrl.searchParams.set("callAction", "answer");
  }
  const destination = targetUrl.href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (clients) => {
      const existing =
        clients.find((client) => client.url.startsWith(self.location.origin) && client.focused) ||
        clients.find((client) => client.url.startsWith(self.location.origin));

      if (existing) {
        if (isIncomingCall) {
          // Do NOT reload an already-open tab — reloading kills CallProvider and drops the call offer.
          existing.postMessage({
            type: "MOUAU_INCOMING_CALL_ACTION",
            action,
            callerId: data.callerId || null,
            video: Boolean(data.video),
          });
          if (action !== "decline") {
            return existing.focus();
          }
          return;
        }
        try {
          await existing.navigate(destination);
        } catch {}
        return existing.focus();
      }

      if (isIncomingCall && action === "decline") {
        return;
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
