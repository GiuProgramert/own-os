// Sends a push notification to a user's devices from the command line:
// `pnpm notify:send ana@example.com "Title" "Body" [/url]`. It runs on the
// server's machine (or in its container), so no HTTP route is needed.
import "./load-env";
import { NestFactory } from "@nestjs/core";
import type { PushNotificationPayload } from "@repo/shared";
import { AppModule } from "./app.module";
import { NotificationsService } from "./notifications/notifications.service";
import { UsersService } from "./users/users.service";

async function main() {
  const email = process.argv[2];
  const title = process.argv[3];
  const body = process.argv[4] ?? "";
  const url = process.argv[5];

  if (!email || !title) {
    throw new UsageError('Usage: pnpm notify:send <email> "<title>" ["<body>"] [<url>]');
  }

  const payload: PushNotificationPayload = { title, body, url };
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ["error", "warn"],
  });

  try {
    const user = await app.get(UsersService).findByEmail(email);

    if (!user) {
      throw new UsageError(`No user with the email ${email}`);
    }

    const result = await app.get(NotificationsService).sendToUser(user.id, payload);
    console.log(
      `Sent: ${result.sent}, expired and removed: ${result.removed}, failed: ${result.failed}`,
    );
  } finally {
    await app.close();
  }
}

class UsageError extends Error {}

main().catch((error: unknown) => {
  console.error(error instanceof UsageError ? error.message : error);
  process.exitCode = 1;
});
