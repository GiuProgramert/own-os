import { Body, Controller, Delete, Get, HttpCode, Post } from "@nestjs/common";
import type {
  CurrentUserResponse,
  PushPublicKeyResponse,
  PushSubscriptionRequest,
  PushUnsubscribeRequest,
} from "@repo/shared";
import { CurrentUser } from "../auth/current-user.decorator";
import { NotificationsService } from "./notifications.service";

/**
 * Lets a logged-in browser turn push notifications on and off. There is
 * deliberately no route that sends: only the server does, through
 * `NotificationsService.sendToUser()`.
 */
@Controller("notifications")
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get("public-key")
  getPublicKey(): PushPublicKeyResponse {
    return this.notificationsService.getPublicKey();
  }

  @Post("subscriptions")
  @HttpCode(204)
  subscribe(
    @CurrentUser() user: CurrentUserResponse,
    @Body() body: Partial<PushSubscriptionRequest> | undefined,
  ): Promise<void> {
    return this.notificationsService.subscribe(user.id, body);
  }

  @Delete("subscriptions")
  @HttpCode(204)
  unsubscribe(
    @CurrentUser() user: CurrentUserResponse,
    @Body() body: Partial<PushUnsubscribeRequest> | undefined,
  ): Promise<void> {
    return this.notificationsService.unsubscribe(user.id, body);
  }
}
