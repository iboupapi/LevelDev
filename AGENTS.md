# LevelDev — notes projet

Plateforme de simulation d'entretien technique (cahier des charges : voir spec fournie par Ibrahima).

## Commandes

- `pnpm install` — installer les dépendances (pnpm 9 workspaces)
- `docker compose up -d postgres` — démarrer Postgres (port hôte **5433**, voir ci-dessous)
- `pnpm --filter @leveldev/api prisma:generate` — générer le client Prisma
- `pnpm --filter @leveldev/api prisma:migrate` — créer/appliquer une migration (`migrate dev`)
- `pnpm --filter @leveldev/api exec prisma migrate deploy` — appliquer en CI/prod
- `pnpm --filter @leveldev/api seed` — seed des technologies
- `pnpm dev` — API (tsx watch, :4000) + web (Vite, :5173) en parallèle
- `pnpm lint` / `pnpm typecheck` / `pnpm test` / `pnpm build` — vérifs CI
- Base de test locale : `leveldev_test` sur le même serveur (créée, migrée)

## Pièges connus

- **Port 5432 occupé** : un PostgreSQL 17 Windows local tourne déjà sur 5432.
  Le conteneur Docker est donc exposé sur **5433** (`docker-compose.yml`).
  `DATABASE_URL` dans `.env` / `vitest.config.ts` pointe sur 5433 ; en CI (GitHub
  Actions) pas de conflit, la CI utilise 5432.
- `apps/api/.env` contient des secrets de dev uniquement — jamais committer de vrais secrets.
- `packages/shared` est consommé comme source TS (pas de build requis pour dev/test ;
  `pnpm build` le compile quand même pour la vérif).
- Règle ESLint : `no-explicit-any` interdit ; tests exemptés des règles `no-unsafe-*`.
- Husky + lint-staged actifs sur pre-commit (lint + format des fichiers stagés).
