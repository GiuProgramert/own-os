# syntax=docker/dockerfile:1

# Production image: one process where the API serves the web build and /api on $PORT
# (README, "Production" and "Docker"). Applies pending migrations, then starts the API.

ARG NODE_VERSION=24

FROM node:${NODE_VERSION}-slim AS base
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /app

# Build: every dependency, then shared, api and web (`pnpm build`).
FROM base AS build
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm build

# Runtime: the api's dependencies only (plus shared). It keeps the api's dev dependencies because
# drizzle-kit applies the migrations. NODE_ENV is set after the install: with it, pnpm skips them.
FROM base AS runtime
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile --filter "api..."

COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY --from=build /app/apps/api/dist apps/api/dist
COPY --from=build /app/apps/web/dist apps/web/dist
COPY apps/api/drizzle.config.ts apps/api/tsconfig.json apps/api/
COPY apps/api/src apps/api/src
COPY apps/api/drizzle apps/api/drizzle

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000
USER node
WORKDIR /app/apps/api

# exec: node replaces the shell, so it gets the platform's SIGTERM and closes its connections.
CMD ["sh", "-c", "node_modules/.bin/drizzle-kit migrate && exec node dist/main.js"]
