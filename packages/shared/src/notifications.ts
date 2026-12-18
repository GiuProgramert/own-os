// Push notifications (Web Push): see the README's "Notifications".

/** Response body of `GET /api/notifications/public-key`. */
export interface PushPublicKeyResponse {
  /** The server's VAPID public key (base64url): the browser needs it to subscribe. */
  publicKey: string;
}

/**
 * Request body of `POST /api/notifications/subscriptions`: what the browser's
 * `PushSubscription.toJSON()` returns (its `expirationTime` is ignored).
 */
export interface PushSubscriptionRequest {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

/** Request body of `DELETE /api/notifications/subscriptions`. */
export interface PushUnsubscribeRequest {
  endpoint: string;
}

/** What the API sends in each push message: the service worker reads it to show it. */
export interface PushNotificationPayload {
  title: string;
  body: string;
  /** Page of the app to open when the notification is tapped, such as `/finances`. */
  url?: string;
}
