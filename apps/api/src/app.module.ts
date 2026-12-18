import { Module } from "@nestjs/common";
import { DrizzleModule } from "@nestjs/drizzle";
import { drizzle } from "drizzle-orm/node-postgres";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { AuthModule } from "./auth/auth.module";
import { FinancesModule } from "./finances/finances.module";
import { NotificationsModule } from "./notifications/notifications.module";

@Module({
  imports: [
    DrizzleModule.forRoot({
      drizzle,
      // Set by load-env, which main.ts and create-user.ts import before this file.
      connection: process.env.DATABASE_URL!,
    }),
    AuthModule,
    FinancesModule,
    NotificationsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
