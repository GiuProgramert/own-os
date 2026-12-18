// Service worker: shows the push notifications the API sends (README,
// "Notifications"). src/lib/push.ts registers it when the user turns them on.
//
// It has no `fetch` handler on purpose: pages and API responses never go
// through it, so nothing is cached or served stale.

self.addEventListener("install", () => {
  // A new version replaces the old one at once: there is no cache to migrate.
  void self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  // Takes control of the open pages, so a tap can navigate them.
  event.waitUntil(self.clients.claim());
});

// The push service delivered a message: its data is a `PushNotificationPayload`
// of @repo/shared ({ title, body, url? }). Browsers require showing it.
self.addEventListener("push", (event) => {
  const payload = readPayload(event.data);

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/icon-192.png",
      data: { url: payload.url },
    }),
  );
});

// The user tapped the notification: open its page in the app.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const url = sameOriginUrl(event.notification.data?.url);

  event.waitUntil(openApp(url));
});

function readPayload(data) {
  try {
    const json = data?.json() ?? {};

    return {
      title: typeof json.title === "string" && json.title ? json.title : "own-os",
      body: typeof json.body === "string" ? json.body : "",
      url: typeof json.url === "string" ? json.url : undefined,
    };
  } catch {
    // Not JSON: show the text as it came.
    return { title: "own-os", body: data?.text() ?? "", url: undefined };
  }
}

/** The notification's page, or the home page if it's missing or on another site. */
function sameOriginUrl(raw) {
  const home = self.location.origin + "/";

  if (!URL.canParse(raw ?? "/", self.location.origin)) return home;

  const url = new URL(raw ?? "/", self.location.origin);

  return url.origin === self.location.origin ? url.href : home;
}

/** Focuses a window of the app and navigates it, or opens a new one. */
async function openApp(url) {
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const appWindow = windows.find((client) => new URL(client.url).origin === self.location.origin);

  if (!appWindow) {
    await self.clients.openWindow(url);
    return;
  }

  try {
    const focused = await appWindow.focus();
    await focused.navigate(url);
  } catch {
    // The window isn't controlled by this worker yet: it can't be navigated.
    await self.clients.openWindow(url);
  }
}
