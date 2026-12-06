ARG NODE_VERSION=24.22.1

FROM node:${NODE_VERSION}-bookworm-slim AS base
WORKDIR /app
ENV COREPACK_HOME=/opt/corepack

# OpenSSL is required by Prisma during generation and at runtime.
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

# Cache the package manager pinned by the project for the runtime user as well.
COPY package.json ./
RUN corepack enable && corepack install

FROM base AS build
ENV NODE_OPTIONS=--dns-result-order=ipv4first

COPY pnpm-workspace.yaml pnpm-lock.yaml ./
COPY patches ./patches

# Workspace package.json files (for caching)
COPY apps/backend/package.json apps/backend/
COPY packages/shared/package.json packages/shared/

# Install full deps (dev + prod) for building
RUN pnpm install --frozen-lockfile

# Keep host node_modules and build outputs out of the Linux build.
COPY packages/shared/tsconfig*.json packages/shared/
COPY packages/shared/src packages/shared/src
COPY apps/backend/tsconfig.json apps/backend/prisma.config.ts apps/backend/
COPY apps/backend/src apps/backend/src

# Generate Prisma client
RUN pnpm -C apps/backend exec prisma generate

# Build workspace
RUN pnpm -C packages/shared build
RUN pnpm -C apps/backend build

# Reinstall only runtime dependencies from the store populated above.
RUN rm -rf node_modules apps/backend/node_modules packages/shared/node_modules \
    && pnpm install --offline --prod --frozen-lockfile \
    && pnpm -C apps/backend exec prisma generate

# -------------------------------
# Production image
# -------------------------------
FROM base AS prod
ENV NODE_ENV=production

# Copy everything from build stage (includes node_modules, built artifacts, prisma files)
COPY --from=build /app ./

EXPOSE 3001
USER node
CMD ["pnpm", "-C", "apps/backend", "start:prod"]
