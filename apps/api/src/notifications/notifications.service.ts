import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import type {
  PushNotificationPayload,
  PushPublicKeyResponse,
  PushSubscriptionRequest,
  PushUnsubscribeRequest,
} from "@repo/shared";
import { sendNotification, WebPushError } from "web-push";
import type { PushSubscription } from "../db/schema";
import { NotificationsRepository } from "./notifications.repository";
import { readVapidDetails, type VapidDetails } from "./vapid";

/**
 * Hosts of the push services of the major browsers. The API only saves
 * endpoints on them: it POSTs to every saved endpoint, so an arbitrary URL
 * would make it call any server.
 */
const PUSH_SERVICE_HOSTS = [
  "fcm.googleapis.com", // Chrome, Edge on Android, Samsung Internet, Opera, Brave
  "updates.push.services.mozilla.com", // Firefox
  "web.push.apple.com", // Safari, and every browser on iPhone
  ".notify.windows.com", // Edge on Windows (any subdomain)
];

/** A P-256 public key, uncompressed: 0x04 followed by its x and y coordinates. */
const P256DH_BYTES = 65;
const AUTH_SECRET_BYTES = 16;
const BASE64URL = /^[A-Za-z0-9_-]+={0,2}$/;

/** How long the push service keeps a message for a phone that is off or offline. */
const MESSAGE_TTL_SECONDS = 24 * 60 * 60;

/** The push service answers these when the subscription expired or the user revoked it. */
const SUBSCRIPTION_GONE_STATUSES = [404, 410];

/** What happened to a notification sent to each of a user's subscriptions. */
export interface PushSendResult {
  sent: number;
  /** Subscriptions that no longer exist: they were deleted. */
  removed: number;
  failed: number;
}

type DeliveryOutcome = keyof PushSendResult;

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly vapid = readVapidDetails();

  constructor(private readonly notificationsRepository: NotificationsRepository) {}

  getPublicKey(): PushPublicKeyResponse {
    const vapid = this.requireVapid();

    return { publicKey: vapid.publicKey };
  }

  async subscribe(userId: number, body: Partial<PushSubscriptionRequest> | undefined) {
    this.requireVapid();

    const endpoint = parseEndpoint(body?.endpoint);
    const p256dh = parseKey(body?.keys?.p256dh, P256DH_BYTES, "keys.p256dh");
    const auth = parseKey(body?.keys?.auth, AUTH_SECRET_BYTES, "keys.auth");

    await this.notificationsRepository.upsert({ userId, endpoint, p256dh, auth });
  }

  async unsubscribe(userId: number, body: Partial<PushUnsubscribeRequest> | undefined) {
    const endpoint = body?.endpoint;

    if (typeof endpoint !== "string" || !endpoint) {
      throw new BadRequestException("endpoint is required");
    }

    await this.notificationsRepository.deleteForUser(endpoint, userId);
  }

  /**
   * Sends a notification to every browser where the user turned them on. For
   * other features (and the `notify:send` command): there is no HTTP route
   * that sends, so nobody can send notifications from outside the server.
   * Never throws because of a push service: failures are counted and logged.
   */
  async sendToUser(userId: number, payload: PushNotificationPayload): Promise<PushSendResult> {
    const result: PushSendResult = { sent: 0, removed: 0, failed: 0 };

    if (!this.vapid) {
      this.logger.warn("Notification not sent: push notifications aren't configured");
      return result;
    }

    const vapid = this.vapid;
    const subscriptions = await this.notificationsRepository.findAllByUser(userId);
    const message = JSON.stringify(payload);
    const outcomes = await Promise.all(
      subscriptions.map((subscription) => this.deliver(subscription, message, vapid)),
    );

    for (const outcome of outcomes) {
      result[outcome]++;
    }

    return result;
  }

  /**
   * Encrypts the message for one browser, signs the request with the VAPID
   * key and POSTs it to the browser's push service, which delivers it.
   */
  private async deliver(
    subscription: PushSubscription,
    message: string,
    vapid: VapidDetails,
  ): Promise<DeliveryOutcome> {
    const target = {
      endpoint: subscription.endpoint,
      keys: { p256dh: subscription.p256dh, auth: subscription.auth },
    };

    try {
      await sendNotification(target, message, {
        vapidDetails: vapid,
        TTL: MESSAGE_TTL_SECONDS,
      });

      return "sent";
    } catch (error) {
      const isGone =
        error instanceof WebPushError && SUBSCRIPTION_GONE_STATUSES.includes(error.statusCode);

      if (isGone) {
        await this.notificationsRepository.deleteById(subscription.id);
        return "removed";
      }

      const reason = error instanceof WebPushError ? `${error.statusCode} ${error.body}` : error;
      this.logger.warn(`Push to subscription ${subscription.id} failed: ${String(reason)}`);

      return "failed";
    }
  }

  private requireVapid(): VapidDetails {
    if (!this.vapid) {
      throw new ServiceUnavailableException("Push notifications aren't configured");
    }

    return this.vapid;
  }
}

function parseEndpoint(raw: unknown): string {
  if (typeof raw !== "string" || !URL.canParse(raw)) {
    throw new BadRequestException("endpoint must be a URL");
  }

  const url = new URL(raw);
  const isKnownPushService = PUSH_SERVICE_HOSTS.some((host) =>
    host.startsWith(".") ? url.hostname.endsWith(host) : url.hostname === host,
  );

  if (url.protocol !== "https:" || !isKnownPushService) {
    throw new BadRequestException("endpoint isn't a known push service");
  }

  return raw;
}

function parseKey(raw: unknown, expectedBytes: number, field: string): string {
  const isBase64url = typeof raw === "string" && BASE64URL.test(raw);

  if (!isBase64url || Buffer.from(raw, "base64url").length !== expectedBytes) {
    throw new BadRequestException(`${field} must be ${expectedBytes} bytes in base64url`);
  }

  return raw;
}
