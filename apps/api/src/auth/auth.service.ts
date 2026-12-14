import { createHash, randomBytes } from 'node:crypto';
import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { SESSION_DURATION_MS, type CurrentUserResponse, type LoginRequest } from '@repo/shared';
import type { User } from '../db/schema';
import { UsersService } from '../users/users.service';
import { AuthRepository } from './auth.repository';

export interface LoginResult {
  user: CurrentUserResponse;
  token: string;
  expiresAt: Date;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly usersService: UsersService,
  ) {}

  async login(body: Partial<LoginRequest> | undefined): Promise<LoginResult> {
    const { email, password } = body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
      throw new BadRequestException('email and password are required');
    }

    const user = await this.usersService.verifyCredentials(email, password);

    // Same error for both: don't reveal which emails have an account.
    if (!user) throw new UnauthorizedException('Wrong email or password');

    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

    await this.authRepository.createSession({
      tokenHash: hashToken(token),
      userId: user.id,
      expiresAt,
    });

    return { user: toResponse(user), token, expiresAt };
  }

  async logout(token: string): Promise<void> {
    await this.authRepository.deleteSession(hashToken(token));
  }

  /** Returns the user a session token belongs to, or `undefined` if it isn't valid. */
  async authenticate(token: string): Promise<CurrentUserResponse | undefined> {
    const session = await this.authRepository.findActiveSession(hashToken(token));
    const user = session && (await this.usersService.findById(session.userId));
    return user && toResponse(user);
  }
}

// A fast hash is enough: unlike passwords, tokens are random and can't be guessed.
function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function toResponse(user: User): CurrentUserResponse {
  return { id: user.id, email: user.email };
}
