import type { PushPublicKeyResponse, PushSubscriptionRequest } from "@repo/shared";
import { apiGet, apiSend } from "./api";

// Push notifications in this browser (README, "Notifications"). The browser
// keeps the subscription: the API only stores a copy, so it can send to it.

/**
 * Whether this device gets notifications:
 * - `on`, `off`: it can, and they are turned on or not.
 * - `blocked`: the user denied the permission; only the browser's settings can undo it.
 * - `needs-install`: an iPhone or iPad in a browser tab; push only works in the installed app.
 * - `unsupported`: the browser has no push, or the page isn't served over HTTPS.
 */
export type PushStatus = "on" | "off" | "blocked" | "needs-install" | "unsupported";

const SERVICE_WORKER_URL = "/sw.js";

export async function getPushStatus(): Promise<PushStatus> {
  if (!isPushSupported()) {
    return isAppleMobile() && !isInstalledApp() ? "needs-install" : "unsupported";
  }

  if (Notification.permission === "denied") return "blocked";

  const subscription = await currentSubscription();

  return subscription ? "on" : "off";
}

/**
 * Asks for the permission, subscribes this browser and saves the subscription
 * in the API. Call it from a click: browsers only show the permission prompt
 * in answer to one.
 */
export async function turnOnPush(): Promise<void> {
  // First, before anything else is awaited: Safari only shows the prompt
  // while it still counts the click as the cause.
  const permission = await Notification.requestPermission();

  if (permission !== "granted") return;

  const registration = await navigator.serviceWorker.register(SERVICE_WORKER_URL);
  await navigator.serviceWorker.ready;

  const { publicKey } = await apiGet<PushPublicKeyResponse>("/notifications/public-key");

  // A subscription made with other server keys can't be reused: start over.
  const previous = await registration.pushManager.getSubscription();
  await previous?.unsubscribe();

  const subscription = await subscribe(registration, publicKey);

  try {
    await apiSend("POST", "/notifications/subscriptions", toRequest(subscription));
  } catch (error) {
    // The API can't send to it, so don't leave the browser subscribed.
    await subscription.unsubscribe();
    throw error;
  }
}

/** Deletes the subscription from the API, then from the browser. */
export async function turnOffPush(): Promise<void> {
  const subscription = await currentSubscription();

  if (!subscription) return;

  await apiSend("DELETE", "/notifications/subscriptions", { endpoint: subscription.endpoint });
  await subscription.unsubscribe();
}

async function subscribe(
  registration: ServiceWorkerRegistration,
  publicKey: string,
): Promise<PushSubscription> {
  try {
    return await registration.pushManager.subscribe({
      // Every push shows a notification: browsers require it.
      userVisibleOnly: true,
      applicationServerKey: base64UrlToBytes(publicKey),
    });
  } catch (error) {
    // Chrome-based browsers say "Registration failed - push service error"
    // when they can't reach their push service: the browser's problem, not the app's.
    const isPushServiceError = error instanceof DOMException && error.name === "AbortError";

    if (!isPushServiceError) throw error;

    throw new Error(
      "Your browser couldn't reach its push service. In Brave, turn on “Use Google services for push messaging” in Settings › Privacy and security. A network that blocks Google's push servers, or a private window, causes this too.",
      { cause: error },
    );
  }
}

function isPushSupported(): boolean {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

/** iPhone or iPad: iPadOS says it's a Mac, but Macs have no touch screen. */
function isAppleMobile(): boolean {
  const userAgent = navigator.userAgent;
  const isIPadAsMac = userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1;

  return /iPhone|iPad|iPod/.test(userAgent) || isIPadAsMac;
}

function isInstalledApp(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration(SERVICE_WORKER_URL);

  return (await registration?.pushManager.getSubscription()) ?? null;
}

function toRequest(subscription: PushSubscription): PushSubscriptionRequest {
  const { keys } = subscription.toJSON();

  return {
    endpoint: subscription.endpoint,
    keys: { p256dh: keys?.p256dh ?? "", auth: keys?.auth ?? "" },
  };
}

/** The VAPID public key comes as base64url text; `subscribe` wants its bytes. */
function base64UrlToBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64);

  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}
