import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { isValidEmail, normalizeEmail } from "@repo/shared";
import { compare, hash } from "bcrypt";
import type { User } from "../db/schema";
import { UsersRepository } from "./users.repository";

const MIN_PASSWORD_LENGTH = 8;
// bcrypt ignores everything after the first 72 bytes.
const MAX_PASSWORD_BYTES = 72;
// Each increment doubles the time it takes to hash, and to guess, a password.
const BCRYPT_COST = 12;

@Injectable()
export class UsersService {
  // Checked when the email doesn't exist, see verifyCredentials.
  private readonly dummyHash = hash("", BCRYPT_COST);

  constructor(private readonly usersRepository: UsersRepository) {}

  findById(id: number): Promise<User | undefined> {
    return this.usersRepository.findById(id);
  }

  findByEmail(email: string): Promise<User | undefined> {
    return this.usersRepository.findByEmail(normalizeEmail(email));
  }

  async create(email: string, password: string): Promise<User> {
    const normalizedEmail = normalizeEmail(email);

    if (!isValidEmail(normalizedEmail)) {
      throw new BadRequestException("Invalid email address");
    }

    if (password.length < MIN_PASSWORD_LENGTH) {
      throw new BadRequestException(
        `The password must have at least ${MIN_PASSWORD_LENGTH} characters`,
      );
    }

    if (Buffer.byteLength(password) > MAX_PASSWORD_BYTES) {
      throw new BadRequestException(
        `The password can't be longer than ${MAX_PASSWORD_BYTES} bytes`,
      );
    }

    const user = await this.usersRepository.create({
      email: normalizedEmail,
      passwordHash: await hash(password, BCRYPT_COST),
    });

    if (!user) {
      throw new ConflictException(`${normalizedEmail} already has an account`);
    }

    return user;
  }

  /** Returns the user if the email and password match, `undefined` if not. */
  async verifyCredentials(email: string, password: string): Promise<User | undefined> {
    const user = await this.usersRepository.findByEmail(normalizeEmail(email));
    // Hash the password even if there is no user: otherwise the faster response
    // would reveal which emails have an account.

    const matches = await compare(password, user?.passwordHash ?? (await this.dummyHash));

    return matches ? user : undefined;
  }
}
