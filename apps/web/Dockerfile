# syntax=docker/dockerfile:1
# Front LevelDev — build Vite puis service statique nginx

FROM node:22-alpine AS build
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
WORKDIR /app

COPY pnpm-workspace.yaml pnpm-lock.yaml package.json tsconfig.base.json ./
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
COPY packages/shared/tsconfig.json packages/shared/
RUN pnpm install --frozen-lockfile --filter @leveldev/web... --filter @leveldev/shared

COPY packages/shared packages/shared
COPY apps/web apps/web
# L'URL de l'API est relative (/api) : le proxy Vite dev est remplacé en prod
# par la config nginx ci-dessous.
RUN pnpm --filter @leveldev/shared build \
 && pnpm --filter @leveldev/web build

FROM nginx:1.27-alpine AS runtime
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
# Template envsubst : l'entrypoint nginx substitue ${API_UPSTREAM} et ${PORT}
# au démarrage (filtre pour ne pas toucher les variables nginx $uri, $host...).
COPY apps/web/nginx.conf /etc/nginx/templates/default.conf.template
ENV NGINX_ENVSUBST_FILTER=API_UPSTREAM|PORT
ENV PORT=10000
EXPOSE 10000
