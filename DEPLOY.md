# Déploiement LevelDev (offres gratuites)

Architecture : API Express+Prisma (Node 22) + front statique (Vite→nginx) + PostgreSQL.
Le dépôt contient des `Dockerfile` multi-étapes pour les deux apps.

## Options d'hébergement comparées

| Critère | **Render** | **Railway** | **Fly.io** |
|---|---|---|---|
| Gratuit API | oui (750 h/mois, sleep après inactivité) | non (essai $5 puis payant) | non (carte requise, petits crédits) |
| PostgreSQL | oui (90 j d'essai puis payant ~0–7 $) | oui (payant) | oui via volumes (payant) |
| Front statique | oui, gratuit | oui | oui |
| Docker | oui | oui | oui (natif) |
| Migrations | manuelles via shell | manuelles | manuelles |

**Recommandation** : Render pour un MVP gratuit (API + Postgres + front sur un seul compte), Fly.io si tu veux un cluster Docker plus propre et acceptes quelques euros/mois. Railway est le plus simple mais le moins « gratuit ».

## Étapes (Render, exemple)

1. **Base** : Render → New → PostgreSQL → note `DATABASE_URL` (utilise le port externe si besoin).
2. **API** : New → Web Service → connecte le repo → Root Directory `apps/api`, Dockerfile détecté → Build `docker build -f apps/api/Dockerfile -t api .` depuis la racine du repo. Variables : `NODE_ENV=production`, `DATABASE_URL`, `WEB_ORIGIN=https://ton-front.onrender.com`, `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET` (32+ chars aléatoires), `LLM_PROVIDER=openai-compatible`, `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL_GENERATION`, `LLM_MODEL_GRADING`, `COOKIE_DOMAIN` = domaine du front, `LLM_DAILY_CALL_CAP=500`.
3. **Migrations** : le conteneur exécute `prisma migrate deploy` au démarrage. Seed technologies : Render Shell → `pnpm --filter @leveldev/api seed` (ou `tsx prisma/seed.ts`).
4. **Front** : New → Static Site → Root `apps/web`, build `pnpm install && pnpm --filter @leveldev/web build`, publish `apps/web/dist`. Rewrite SPA : `/* → /index.html`.
5. **Proxy API** : le front appelle `/api/v1` en relatif → configure un redirect/proxy. Sur Render, utilise un service unique : déploie front+API via le `Dockerfile` web (nginx) avec `API_UPSTREAM=https://ton-api.onrender.com`, ou un reverse proxy (Caddy/Cloudflare) devant les deux.
6. **Santé** : `GET https://ton-api.onrender.com/api/v1/health` doit répondre `{"status":"ok","db":"up"}`.

## Checklist avant mise en ligne

- [ ] `NODE_ENV=production` (active cookies `secure`, validation des secrets au boot — l'API **refuse de démarrer** si un secret est vide/par défaut)
- [ ] `WEB_ORIGIN` = URL HTTPS exacte du front (CORS liste blanche, virgules si plusieurs)
- [ ] `DATABASE_URL` externe (jamais localhost)
- [ ] `LLM_DAILY_CALL_CAP` réglé selon ton quota provider
- [ ] `ANON_ATTEMPT_RETENTION_DAYS=365` + cron quotidien : `pnpm --filter @leveldev/api purge:anon`
- [ ] Rate limiting global actif (100 req/min) — ajuster si besoin derrière un proxy
- [ ] Quotas `/tests` : `QUOTA_PRACTICE_PER_DAY`, `QUOTA_RECRUITER_PER_DAY`

## Limites des offres gratuites à connaître

- **Sleep** : Render endort l'API après ~15 min sans trafic → cold start ~30–60 s, et la file de génération peut expirer. Prévois un ping (cron-job.org) ou accepte la latence.
- **Postgres Render gratuit** : 90 jours seulement, puis payant (~7 $/mois). Alternative : Supabase/Neon gratuit (connection string externe dans `DATABASE_URL`).
- **Quota LLM** : les free tiers (Gemini ~ RPM limités) → `LLM_DAILY_CALL_CAP` protège les coûts ; sur Anthropic, fixe une limite de dépense console.
- **Volumes** : pas de filesystem persistant gratuit → tout est en base, OK.
