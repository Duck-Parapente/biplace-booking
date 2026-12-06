ARG NODE_VERSION=24.22.1

FROM node:${NODE_VERSION}-bookworm-slim AS base
WORKDIR /app
ENV COREPACK_HOME=/opt/corepack

# OpenSSL is required by Prisma during generation and at runtime.
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

# Cache the package manager pinned by the project for the runtime user as well.
COPY package.json ./
RUN corepack enable && corepack install

FROM base AS dependencies
ENV NODE_OPTIONS=--dns-result-order=ipv4first

COPY pnpm-workspace.yaml pnpm-lock.yaml ./
COPY patches ./patches

# Workspace package.json files (for caching)
COPY apps/backend/package.json apps/backend/
COPY packages/shared/package.json packages/shared/

# Install full deps (dev + prod) for building
RUN pnpm install --frozen-lockfile

FROM dependencies AS build
COPY apps/backend/prisma.config.ts apps/backend/
COPY apps/backend/src/libs/database/prisma/schema.prisma apps/backend/src/libs/database/prisma/
RUN pnpm -C apps/backend exec prisma generate

COPY packages/shared/tsconfig*.json packages/shared/
COPY packages/shared/src packages/shared/src
RUN pnpm -C packages/shared build

COPY apps/backend/tsconfig.json apps/backend/
COPY apps/backend/src apps/backend/src
RUN pnpm -C apps/backend build

# Cache runtime dependencies separately so an application edit only recompiles code.
FROM dependencies AS runtime-dependencies
RUN rm -rf node_modules apps/backend/node_modules packages/shared/node_modules \
    && pnpm install --offline --prod --frozen-lockfile
COPY apps/backend/prisma.config.ts apps/backend/
COPY apps/backend/src/libs/database/prisma/schema.prisma apps/backend/src/libs/database/prisma/
RUN pnpm -C apps/backend exec prisma generate

# -------------------------------
# Production image
# -------------------------------
FROM base AS prod
ENV NODE_ENV=production

COPY --from=runtime-dependencies /app ./
COPY packages/shared/tsconfig*.json packages/shared/
COPY packages/shared/src packages/shared/src
COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY apps/backend/tsconfig.json apps/backend/
COPY apps/backend/src apps/backend/src
COPY --from=build /app/apps/backend/dist apps/backend/dist

EXPOSE 3001
USER node
CMD ["pnpm", "-C", "apps/backend", "start:prod"]
