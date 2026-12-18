import { Logger } from "@nestjs/common";

/**
 * The server's VAPID identity: push services check that every message is
 * signed with the private key that matches the public key the browser
 * subscribed with. `subject` is a `mailto:` or `https:` contact for them.
 */
export interface VapidDetails {
  subject: string;
  publicKey: string;
  privateKey: string;
}

const logger = new Logger("Notifications");

/**
 * Reads the `VAPID_*` variables. Returns `undefined`, so push notifications
 * are off, when they aren't all set.
 */
export function readVapidDetails(): VapidDetails | undefined {
  const subject = process.env.VAPID_SUBJECT;
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;

  if (!subject && !publicKey && !privateKey) return undefined;

  if (!subject || !publicKey || !privateKey) {
    logger.warn(
      "Push notifications are off: set VAPID_SUBJECT, VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY",
    );
    return undefined;
  }

  // Push services reject anything else, so every send would fail.
  const isValidSubject =
    /^mailto:\S+@\S+$/.test(subject) || (URL.canParse(subject) && subject.startsWith("https:"));

  if (!isValidSubject) {
    logger.warn(
      "Push notifications are off: VAPID_SUBJECT must be mailto:you@example.com or an https URL",
    );
    return undefined;
  }

  return { subject, publicKey, privateKey };
}
