# syntax=docker/dockerfile:1
# API LevelDev — build multi-étapes (pnpm monorepo)

FROM node:22-alpine AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
# openssl requis par les postinstall Prisma (@prisma/engines) pour détecter
# la bonne version d'OpenSSL et télécharger les bons engines.
RUN apk add --no-cache openssl
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
WORKDIR /app

# ---- deps ----
FROM base AS deps
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/
COPY packages/shared/tsconfig.json packages/shared/
RUN pnpm install --frozen-lockfile --filter @leveldev/api... --filter @leveldev/shared

# ---- build ----
FROM deps AS build
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @leveldev/shared build \
 && pnpm --filter @leveldev/api exec prisma generate \
 && pnpm --filter @leveldev/api build

# ---- runtime ----
FROM node:22-alpine AS runtime
ENV NODE_ENV=production
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN apk add --no-cache openssl \
 && corepack enable && corepack prepare pnpm@9.15.0 --activate \
 && addgroup -S app && adduser -S app -G app
WORKDIR /app

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /app/packages/shared/node_modules ./packages/shared/node_modules
COPY --from=build /app/packages/shared/dist ./packages/shared/dist
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/api/prisma ./apps/api/prisma
COPY --from=build /app/apps/api/package.json ./apps/api/package.json
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=build /app/pnpm-lock.yaml ./pnpm-lock.yaml

# node_modules est copié depuis le stage build (propriétaire root) :
# le user app doit pouvoir y écrire (prisma engines, etc.).
RUN chown -R app:app /app
USER app
EXPOSE 4000
WORKDIR /app/apps/api
# Migrations + seed idempotents au démarrage, puis serveur.
CMD ["sh", "-c", "pnpm exec prisma migrate deploy && node dist/seed.js && node dist/index.js"]
