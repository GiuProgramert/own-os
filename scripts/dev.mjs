#!/usr/bin/env node
// Runs the same package script in several workspace apps together, with prefixed logs.
// Usage: pnpm dev    (or: node scripts/dev.mjs)        → "dev" in shared + api + web, watch mode
//        pnpm start  (or: node scripts/dev.mjs start)  → "start" in api with NODE_ENV=production;
//                                                         the API also serves the web build

import { spawn, spawnSync } from "node:child_process";
import { createInterface } from "node:readline";

const isWindows = process.platform === "win32";
const script = process.argv[2] ?? "dev";

// `scripts`: the scripts each app takes part in.
const allApps = [
  { name: "shared", filter: "@repo/shared", color: "\x1b[33m", scripts: ["dev"] }, // yellow
  { name: "api", filter: "api", color: "\x1b[35m", scripts: ["dev", "start"] }, // magenta
  { name: "web", filter: "web", color: "\x1b[36m", scripts: ["dev"] }, // cyan
];
const apps = allApps.filter((a) => a.scripts.includes(script));
if (apps.length === 0) {
  console.error(`No app runs the "${script}" script.`);
  process.exit(1);
}
const env = {
  ...process.env,
  FORCE_COLOR: "1",
  ...(script === "start" && { NODE_ENV: process.env.NODE_ENV ?? "production" }),
};

const RESET = "\x1b[0m";
const pad = Math.max(...apps.map((a) => a.name.length));
const children = [];
let shuttingDown = false;

function prefixStream(stream, app, target) {
  const label = `${app.color}[${app.name.padEnd(pad)}]${RESET} `;
  createInterface({ input: stream }).on("line", (line) => {
    target.write(label + line + "\n");
  });
}

function start(app) {
  const child = spawn("pnpm", ["--filter", app.filter, script], {
    stdio: ["inherit", "pipe", "pipe"],
    env,
    shell: isWindows,
    // Own process group on POSIX so we can kill the whole tree (pnpm -> nest/vite -> node).
    detached: !isWindows,
  });

  prefixStream(child.stdout, app, process.stdout);
  prefixStream(child.stderr, app, process.stderr);

  child.on("exit", (code, signal) => {
    if (shuttingDown) return;
    console.log(
      `${app.color}[${app.name.padEnd(pad)}]${RESET} exited (${signal ?? `code ${code}`}), stopping all apps...`,
    );
    shutdown(code ?? 1);
  });

  children.push(child);
}

function kill(child, signal) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  try {
    if (isWindows) {
      spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
        stdio: "ignore",
      });
    } else {
      process.kill(-child.pid, signal); // negative pid = whole process group
    }
  } catch {
    // already gone
  }
}

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;

  for (const child of children) kill(child, "SIGTERM");

  // Force kill anything still alive after a grace period.
  const timer = setTimeout(() => {
    for (const child of children) kill(child, "SIGKILL");
    process.exit(exitCode);
  }, 5000);
  timer.unref();

  Promise.all(
    children.map(
      (c) =>
        new Promise((resolve) =>
          c.exitCode !== null || c.signalCode !== null
            ? resolve()
            : c.once("exit", resolve),
        ),
    ),
  ).then(() => process.exit(exitCode));
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

// Entry point of the application
if (script === "dev") {
  // The API loads @repo/shared's compiled output: build it once so it exists
  // before the API starts; its "dev" script then rebuilds it on change.
  const build = spawnSync("pnpm", ["--filter", "@repo/shared", "build"], {
    stdio: "inherit",
    shell: isWindows,
  });
  if (build.status !== 0) process.exit(build.status ?? 1);
}
for (const app of apps) start(app);
