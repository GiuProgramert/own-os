import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerModule } from "@nestjs/throttler";
import { UsersModule } from "../users/users.module";
import { AuthController } from "./auth.controller";
import { AuthGuard } from "./auth.guard";
import { AuthRepository } from "./auth.repository";
import { AuthService } from "./auth.service";
import { LOGIN_THROTTLE } from "./login-throttle";

@Module({
  imports: [UsersModule, ThrottlerModule.forRoot(LOGIN_THROTTLE)],
  controllers: [AuthController],
  providers: [
    AuthService,
    AuthRepository,
    // Registers the guard for the whole API, not just this module.
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AuthModule {}
