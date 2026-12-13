import { Injectable } from '@nestjs/common';
import type { HealthResponse } from '@repo/shared';

@Injectable()
export class AppService {
  getHealth(): HealthResponse {
    return {
      status: 'ok',
      message: 'Hello from NestJS',
      timestamp: new Date().toISOString(),
    };
  }
}
