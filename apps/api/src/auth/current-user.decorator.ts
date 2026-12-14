import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { CurrentUserResponse } from '@repo/shared';
import type { AuthenticatedRequest } from './auth.guard';

/** The logged-in user. Not available on `@Public()` routes. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): CurrentUserResponse =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
