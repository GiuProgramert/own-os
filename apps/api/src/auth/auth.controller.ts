import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from "@nestjs/common";
import { ThrottlerGuard } from "@nestjs/throttler";
import type { CurrentUserResponse, LoginRequest } from "@repo/shared";
import type { Request, Response } from "express";
import { AuthService } from "./auth.service";
import { CurrentUser } from "./current-user.decorator";
import { Public } from "./public.decorator";
import { clearSessionCookie, readSessionCookie, setSessionCookie } from "./session-cookie";

@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  // Limits the attempts per IP and per email (login-throttle.ts).
  @UseGuards(ThrottlerGuard)
  @Post("login")
  @HttpCode(200)
  async login(
    @Body() body: Partial<LoginRequest> | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<CurrentUserResponse> {
    const { user, token, expiresAt } = await this.authService.login(body);
    setSessionCookie(res, token, expiresAt);
    return user;
  }

  // Public so that an expired session can still clear its cookie.
  @Public()
  @Post("logout")
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const token = readSessionCookie(req);
    if (token) await this.authService.logout(token);
    clearSessionCookie(res);
  }

  @Get("me")
  getMe(@CurrentUser() user: CurrentUserResponse): CurrentUserResponse {
    return user;
  }
}
