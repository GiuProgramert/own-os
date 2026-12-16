// Creates a user from the command line: `pnpm user:create ana@example.com`.
// Asks for the password, or reads it from stdin when it's piped.
import "./load-env";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { HttpException } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { UsersService } from "./users/users.service";

async function main() {
  const email = process.argv[2];

  if (!email) {
    throw new UsageError("Usage: pnpm user:create <email>");
  }

  const password = await readPassword();
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ["error", "warn"],
  });

  try {
    const user = await app.get(UsersService).create(email, password);
    console.log(`Created user ${user.email}`);
  } finally {
    await app.close();
  }
}

async function readPassword(): Promise<string> {
  if (!process.stdin.isTTY) {
    const chunks: Buffer[] = [];
    for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
    return Buffer.concat(chunks)
      .toString()
      .replace(/\r?\n$/, "");
  }

  // readline echoes what is typed to its output: discard it to hide the password.
  const output = new Writable({ write: (_chunk, _encoding, done) => done() });
  const readline = createInterface({ input: process.stdin, output, terminal: true });

  readline.on("SIGINT", () => process.exit(130));

  const ask = async (question: string) => {
    process.stdout.write(question);
    const answer = await readline.question("");
    process.stdout.write("\n");
    return answer;
  };

  try {
    const password = await ask("Password: ");
    if ((await ask("Repeat the password: ")) !== password) {
      throw new UsageError("The passwords don't match");
    }
    return password;
  } finally {
    readline.close();
  }
}

class UsageError extends Error {}

main().catch((error: unknown) => {
  // Expected errors (bad email, email taken) don't need a stack trace.
  const expected = error instanceof UsageError || error instanceof HttpException;
  console.error(expected ? error.message : error);
  process.exitCode = 1;
});
