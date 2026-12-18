# own-os

pnpm workspace with a NestJS API and a React (Vite) frontend, both in TypeScript.

```
apps/
  api/   NestJS backend   → http://localhost:3000/api
  web/   React + Vite     → http://localhost:5173
packages/
  shared/  @repo/shared: types, constants and helpers shared by api and web
design/
  shadcn.lib.pen   shared shadcn/ui kit for the designs (pen.dev)
  pages/           one .pen design per page
scripts/
  dev.mjs   runs a script in the apps together with prefixed logs (pnpm dev / pnpm start)
```

## Getting started

```bash
pnpm install
cp .env.example .env   # then set DATABASE_URL (see "Database")
pnpm db:migrate        # creates the tables
pnpm user:create you@example.com   # asks for a password
pnpm dev               # runs node scripts/dev.mjs → API + web with hot reload
```

Open http://localhost:5173 and log in. The home page is a menu of apps: edit `APP_MENU` in `apps/web/src/lib/app-menu.ts` to change its entries.

`Ctrl+C` stops both apps. If either app crashes, the other one is stopped too.

## Shared code

Code used by both apps (API request and response types, constants, helpers) lives in `packages/shared/src`. Both apps depend on it as `"@repo/shared": "workspace:*"`:

```ts
import { API_PREFIX, type HealthResponse } from "@repo/shared";
```

To add something, create or edit a file in `packages/shared/src` and re-export it from `src/index.ts`: `export * from "./my-file.js";` for values, `export type * from "./my-file.js";` for type-only files. Relative imports need the `.js` extension.

It runs in both the browser and Node, so it can't use DOM or Node APIs (its `tsconfig.json` includes neither).

How it's resolved:

- Type-checking (both apps) and the web app (Vite, dev and build) use the TypeScript source directly, through the package's `@repo/source` export condition (`customConditions` in the apps' tsconfigs, `resolve.conditions` in `vite.config.ts`).
- The API at runtime loads the compiled `packages/shared/dist` (ES modules, loaded by the CommonJS API through `require`). `pnpm build` builds it before the apps; `pnpm dev` builds it once and then rebuilds it on change, which restarts the API.

## Routing (web)

The web app uses [TanStack Router](https://tanstack.com/router) with [file-based routing](https://tanstack.com/router/latest/docs/routing/file-based-routing): each file in `apps/web/src/routes` is a route, and `__root.tsx` wraps every page. Files in `_app/` are the pages that need a logged-in user; `_app.tsx` checks it. Names that start with `_` aren't part of the URL: `_app/_home/about.tsx` is `/about`.

There are two layouts in `_app/`:

- `_app/_home.tsx`, with a top bar, for the home page and About (`_app/_home/`).
- `AppLayout` (`src/components/app-layout.tsx`), with a sidebar on desktop and a bottom bar on mobile, for each app of the home page menu. The app's route file (`_app/<app>.tsx`) renders it with the app's entry in `APP_MENU`, its sidebar links and the links of its bottom bar; the app's pages go in `_app/<app>/` and put their content in `AppPage`. The `add-feature` skill has an example.

`apps/web/src/routeTree.gen.ts` is generated from that folder by `pnpm dev` and `pnpm build`. Don't edit it, but commit it along with route changes: `pnpm typecheck` and `pnpm lint` need it and don't run Vite.

## Styles (web)

The web app uses [Tailwind CSS](https://tailwindcss.com) v4 through its Vite plugin (`vite.config.ts`); there is no `tailwind.config.js`. `apps/web/src/index.css` imports it (`@import "tailwindcss";`); theme values (see below) and global styles (`@layer base`) go there too. Style components with utility classes in `className`. Tailwind finds the classes by scanning the source, so write class names out in full (`text-red-600`, not `` `text-${color}-600` ``).

Its base styles (Preflight) reset browser defaults: headings, lists and links have no size, bullets or color until you add classes. `dark:` classes apply when `<html>` has the `dark` class, which a script in `index.html` sets from the OS setting.

### Components (shadcn/ui)

UI components come from [shadcn/ui](https://ui.shadcn.com) (Base UI version, `nova` style, configured in `apps/web/components.json`), with [Lucide](https://lucide.dev) icons and the Geist font. They are copied into `apps/web/src/components/ui`, so they can be edited. Add more from `apps/web`:

```bash
cd apps/web
pnpm dlx shadcn@latest add dialog
```

shadcn writes them in its own style (no semicolons): run `pnpm format` afterwards.

Import them with the `@` alias, which points to `apps/web/src`:

```tsx
import { Button } from "@/components/ui/button";
```

The theme is a set of CSS variables in `index.css`: light values in `:root`, dark ones in `.dark`. `@theme inline` turns them into classes (`--primary` → `bg-primary`). To add a token, add it in all three.

### Page designs

Pages are designed with [pen.dev](https://pen.dev) (VS Code extension), one file per page in `design/pages`. They all import `design/shadcn.lib.pen`, a shadcn/ui kit with the same token names as `index.css`: when a token changes in one, change it in the other. Page files that are open when the kit changes show the change after you reopen them.

The `design-page` Claude skill creates and edits these designs through the Pencil MCP server, which only sees files open in the editor. It doesn't write app code.

## Database (api)

The API uses [Drizzle ORM](https://orm.drizzle.team) with PostgreSQL, through [`@nestjs/drizzle`](https://docs.nestjs.com/data/drizzle) and the `pg` driver. `drizzle-orm` and `drizzle-kit` are v1 release candidates, the version the Nest docs use: keep both on the same version.

| File in `apps/api`  | Purpose                                                 |
| ------------------- | ------------------------------------------------------- |
| `src/db/schema.ts`  | The tables and their row types                          |
| `src/app.module.ts` | Registers the connection with `DrizzleModule.forRoot()` |
| `drizzle.config.ts` | drizzle-kit configuration (migrations, studio)          |
| `drizzle/`          | Generated SQL migrations: commit them                   |

Create the PostgreSQL database yourself and set `DATABASE_URL` in `.env`. After every change to `schema.ts`, run `pnpm db:generate` to write the SQL migration, then `pnpm db:migrate` to apply it. The API doesn't apply migrations when it starts.

Each feature that uses the database has a repository (`src/<feature>/<feature>.repository.ts`) with its queries: controller → service → repository. Only repositories inject the database; no module import is needed:

```ts
@Injectable()
export class PostsRepository {
  constructor(@InjectDrizzle() private readonly db: NodePgDatabase) {}
}
```

## Finances app

The Finances app (`/finances`) rebuilds OwnMonetaryApp from `docs/financial-app-specification.md`; its pages are in Spanish. The API is under `/api/finances` (`apps/api/src/finances`, one folder per module), the pages in `apps/web/src/routes/_app/finances`.

Modules: dashboard (its aggregations come from `/api/finances/reports`), accounts, movements (list, calendar and the «Analizar con IA» prompt), transfers, movement types, budgets, debts and investments (CDAs and mutual funds). Bank statement import isn't built yet.

- Account balances are kept by a database trigger on `movements`, created by the custom migration `finances_balance_trigger_and_system_types` along with the two system movement types (their fixed ids are `SYSTEM_MOVEMENT_TYPE_IDS` in `@repo/shared`). Never write `accounts.current_balance` directly.
- Movement dates are Paraguay local time without a zone (`YYYY-MM-DDTHH:mm`), and "today" is always Paraguay's (`paraguayToday()` in `@repo/shared`).
- Movement types are one catalogue for every user; only the user whose email is `FINANCES_OWNER_EMAIL` can change it.

## Authentication

Users log in with email and password on `/login`. There is no sign-up or password reset yet: create users with `pnpm user:create <email>`, which asks for the password (or reads it from stdin).

| Route (under `/api`) |                                                               |
| -------------------- | ------------------------------------------------------------- |
| `POST /auth/login`   | Checks the credentials, creates a session and sets its cookie |
| `POST /auth/logout`  | Deletes the session and the cookie                            |
| `GET /auth/me`       | The logged-in user, or 401                                    |

- Sessions last 30 days and are rows in the `sessions` table: deleting one logs that browser out. The browser holds a random token in an `httpOnly`, `SameSite=Lax` cookie, and the table stores only its hash.
- In production the cookie is also `Secure`: serve the app over HTTPS. Over plain HTTP, login only works on `localhost`, and not in every browser.
- Passwords are hashed with bcrypt (`apps/api/src/users/users.service.ts`).
- Login attempts are rate limited (`apps/api/src/auth/login-throttle.ts`, `@nestjs/throttler`): 5 a minute per client IP and 20 an hour per email, every attempt counted. Past a limit the API answers 429 for 15 minutes (per IP) or an hour (per email). The counters live in memory, so a restart resets them. Behind a proxy, set `CLIENT_IP_HEADER` (see "Docker"): otherwise every client shares the proxy's IP.

Every API route needs a session (`AuthGuard`, registered globally in `AuthModule`). Mark the exceptions with `@Public()`, and get the logged-in user with `@CurrentUser()`:

```ts
@Get()
findMine(@CurrentUser() user: CurrentUserResponse) { ... }
```

## Notifications

The API sends push notifications to the user's devices with [Web Push](https://developer.mozilla.org/en-US/docs/Web/API/Push_API), the standard for web apps and PWAs, through the [`web-push`](https://github.com/web-push-libs/web-push) package (`apps/api/src/notifications`). No Firebase or native app is involved:

1. The server has a VAPID key pair (`VAPID_*` variables). Push services check that each message is signed with the private key that matches the public key the browser subscribed with.
2. In the browser, a service worker subscribes with that public key (`GET /api/notifications/public-key`) after the user allows notifications. The browser returns a subscription: an endpoint URL on its push service (Google, Apple, Mozilla, Microsoft) and two encryption keys.
3. The web app saves it with `POST /api/notifications/subscriptions` (a `push_subscriptions` row of the logged-in user, one per browser).
4. To notify a user, the API encrypts the message (a JSON `PushNotificationPayload` from `@repo/shared`) for each of their subscriptions and POSTs it to its endpoint. The push service delivers it, even with the app closed, and the service worker shows it.

| Route (under `/api`)                  |                                                                |
| ------------------------------------- | -------------------------------------------------------------- |
| `GET /notifications/public-key`       | The VAPID public key, or 503 if notifications are off          |
| `POST /notifications/subscriptions`   | Saves the browser's subscription (`PushSubscription.toJSON()`) |
| `DELETE /notifications/subscriptions` | Deletes it (body `{ "endpoint": ... }`)                        |

- No route sends notifications, on purpose: only the server does, so nobody can send them by calling the API. Features inject `NotificationsService` (import `NotificationsModule`) and call `sendToUser(userId, { title, body, url })`. It never throws because of a push service: failures are logged.
- Subscriptions that the push service reports as gone (404 or 410: expired, or the user turned notifications off) are deleted when a send finds them.
- Only endpoints on the major browsers' push services are accepted (`PUSH_SERVICE_HOSTS` in `notifications.service.ts`), so the API can't be made to POST to any other server.
- Send one by hand from the server's machine: `pnpm notify:send you@example.com "Title" "Body" /finances`. In the Docker container: `node dist/send-notification.js <email> "<title>" ["<body>"] [<url>]`.
- Generate the keys once with `pnpm --filter api exec web-push generate-vapid-keys` and keep them: new keys invalidate every subscription, and each browser must subscribe again.
- On iPhone, push only works in the installed app (iOS 16.4 or later), not in a Safari tab. On Android it also works in Chrome.

In the web app, the Notifications app (`/notifications`, `design/pages/notifications.pen`) turns them on and off for the current device:

- `apps/web/src/lib/push.ts` asks for the permission, registers the service worker, subscribes and saves the subscription (or deletes it). It also tells the page the device's status: on, off, blocked (the user denied the permission: only the browser's settings can undo it), needs install (iPhone or iPad in a browser tab) or unsupported (no push, or not HTTPS).
- `apps/web/public/sw.js`, the service worker, shows each notification and opens its `url` in the app when it's tapped. It has no `fetch` handler (see "Install on a phone").
- Browsers only allow push on HTTPS or `localhost`: to try it on a phone, use the production URL, not the dev server's LAN address.

## Scripts (root)

| Command                                                 | Description                                                                                      |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `pnpm dev`                                              | Start shared + API + web in watch mode                                                           |
| `pnpm build`                                            | Build shared, then both apps (`*/*/dist`)                                                        |
| `pnpm start`                                            | Run the build in production mode: the API serves the web app and `/api` on http://localhost:3000 |
| `pnpm typecheck`                                        | Type-check shared and both apps                                                                  |
| `pnpm lint`                                             | Lint the whole repo with ESLint (`eslint.config.js`)                                             |
| `pnpm format`                                           | Format the whole repo with Prettier (`.prettierrc.json`)                                         |
| `pnpm format:check`                                     | Check the formatting without changing files                                                      |
| `pnpm db:generate`                                      | Write a SQL migration from the changes in the schema                                             |
| `pnpm db:migrate`                                       | Apply the pending migrations to the database                                                     |
| `pnpm user:create <email>`                              | Create a user, who can then log in                                                               |
| `pnpm notify:send <email> "<title>" ["<body>"] [<url>]` | Send a push notification to a user's devices (see "Notifications")                               |
| `pnpm db:studio`                                        | Browse the database with Drizzle Studio                                                          |

Linting is configured once at the root, in `eslint.config.js`: typescript-eslint's type-aware recommended rules for all TypeScript (each file checked with the tsconfig that includes it), plus React Hooks and React Refresh rules in `apps/web/src`. Lint one folder with `pnpm lint apps/api`.

Formatting is [Prettier](https://prettier.io), also once at the root: double quotes, 100 columns, otherwise Prettier's defaults (`.prettierrc.json`). It formats every file it supports except those in `.gitignore` and `.prettierignore` (the lockfile, `routeTree.gen.ts` and the generated migrations). Format one path with `pnpm format apps/web/src`; enable format-on-save in your editor to keep files formatted as you work.

Run a script in one app only: `pnpm --filter api <script>` / `pnpm --filter web <script>`.
Add a dependency: `pnpm --filter api add <pkg>`.

`pnpm --filter web preview` serves the web build alone on http://localhost:4173 (`vite preview`, proxies `/api` to the API).

## Production

`pnpm build`, then `pnpm start` (or `NODE_ENV=production node apps/api/dist/main.js`). With `NODE_ENV=production` the API also serves `apps/web/dist`: the web app and the API share one origin, so the relative `/api` URLs work without CORS. Page routes the API doesn't know return `index.html`, for client-side routing. The API finds the web build at `../../web/dist` relative to its own `dist`, so deploy both `dist` folders keeping the `apps/` layout, along with `packages/shared/dist` and the installed `node_modules`.

Apply the migrations with `pnpm db:migrate` before starting a new version. It needs the dev dependencies and the `apps/api` sources, so run it from a full checkout with `DATABASE_URL` pointing to the production database.

### Docker

The `Dockerfile` at the root builds that layout into one image, for Railway, Render or any host that runs a Dockerfile. When the container starts it applies the pending migrations (`drizzle-kit migrate`), then starts the API on `$PORT` (3000 if unset). The platform sets the variables; the image has no `.env`.

```bash
docker build -t own-os .
docker run -p 3000:3000 -e DATABASE_URL=postgres://... -e FINANCES_OWNER_EMAIL=you@example.com own-os
```

- Set `DATABASE_URL` and `FINANCES_OWNER_EMAIL`. Use `/api/health` as the health check path.
- Set `CLIENT_IP_HEADER` to the header where the platform's proxy puts the client's IP, so the login limit is per client: `X-Real-IP` on Railway. Only use a header the proxy overwrites, or clients could forge it.
- Serve it over HTTPS (the platforms do): the session cookie is `Secure`.
- Run one instance: every instance applies the migrations when it starts.
- Create users from a checkout with `DATABASE_URL` set to the production database's external URL (`pnpm user:create <email>`), or with a shell in the container: `node dist/create-user.js <email>`.

### Install on a phone

The web app is installable (a PWA): `apps/web/public/manifest.webmanifest`, the icons next to it and the tags in `apps/web/index.html`. Open the production URL (it must be HTTPS) and install it: on Android, Chrome's menu > "Install app" (or "Add to Home screen"); on iPhone, Safari's Share > "Add to Home Screen". It opens full screen, without the browser bar. On iPhone the installed app keeps its own cookies, so log in once more inside it.

The app needs the network (no offline mode), and a page or API response is never served stale from a cache. Its only service worker, `public/sw.js`, shows the push notifications (see "Notifications") and has no `fetch` handler, so requests never go through it: keep it that way unless offline mode becomes a goal.

The icons are drawn in `favicon.svg` (rounded, also the favicon) and `icon-maskable.svg` (full bleed, for Android's masks and iOS). After changing them, render the PNGs again from `apps/web/public` with ImageMagick:

```bash
convert -background none -density 384 favicon.svg -resize 192x192 -depth 8 icon-192.png
convert -background none -density 384 favicon.svg -resize 512x512 -depth 8 icon-512.png
convert -density 384 icon-maskable.svg -resize 512x512 -alpha off -depth 8 icon-maskable-512.png
convert -density 384 icon-maskable.svg -resize 180x180 -alpha off -depth 8 apple-touch-icon.png
```

The manifest's and `index.html`'s colors are `--background` of `apps/web/src/index.css` (light and dark): change them together.

## Environment variables

Copy `.env.example` to `.env` at the repo root (git-ignored). Both apps read it: the API in `apps/api/src/load-env.ts`, Vite in `apps/web/vite.config.ts`. Variables already set in the shell take priority over the file.

| Variable               | App | Default                                                                                                      |
| ---------------------- | --- | ------------------------------------------------------------------------------------------------------------ |
| `PORT`                 | api | `3000`                                                                                                       |
| `NODE_ENV`             | api | unset; `production` (set by `pnpm start`) makes the API serve the web build                                  |
| `DATABASE_URL`         | api | none: PostgreSQL connection URL, required to use the database                                                |
| `API_URL`              | web | `http://localhost:3000` (Vite proxy target, dev and preview)                                                 |
| `FINANCES_OWNER_EMAIL` | api | empty: email of the user who manages the Finances movement types; empty means nobody can                     |
| `CLIENT_IP_HEADER`     | api | empty: header with the client's IP set by the proxy (`X-Real-IP` on Railway); empty uses the connection's IP |
| `VAPID_SUBJECT`        | api | empty: contact for the push services, `mailto:you@example.com` or an https URL (see "Notifications")         |
| `VAPID_PUBLIC_KEY`     | api | empty: VAPID public key; push notifications are off unless the three `VAPID_*` are set                       |
| `VAPID_PRIVATE_KEY`    | api | empty: VAPID private key, a secret                                                                           |

The web client only sees variables prefixed with `VITE_` (`import.meta.env.VITE_*`), also read from the root `.env`.
