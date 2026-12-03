# Déploiement LevelDev (offres gratuites)

Architecture : API Express+Prisma (Node 22) + front statique (Vite→nginx) + PostgreSQL.
Le dépôt contient des `Dockerfile` multi-étapes pour les deux apps.

## Architecture recommandée (100 % gratuite, sans expiration)

| Brique | Service | Offre gratuite (vérifiée nov. 2026) |
|---|---|---|
| API | **Render** Web Service (Docker) | 512 Mo RAM, sleep après ~15 min d'inactivité |
| Base | **Neon** Postgres serverless | 100 CU-h/mois par projet, 1 Go stockage, scale-to-zero après 5 min, **pas d'expiration** |
| Front+proxy | **Render** Web Service (Docker `apps/web/Dockerfile`, nginx) | 512 Mo RAM, sleep après ~15 min — sert le front et proxifie `/api/` |

Pourquoi Neon plutôt que Render Postgres : la base Render gratuite **expire après 90 jours** ; Neon reste gratuite sans limite de durée (seulement des quotas d'usage : compute/stockage/transfer).

### Pourquoi le cookie `sameSite=lax` fonctionne

Le cookie `ld_refresh` est posé par l'API (`api.onrender.com`) et renvoyé par le front (`app.onrender.com`). `sameSite` se base sur le **site** (domaine eTLD+1), pas l'origine : `app.onrender.com` et `api.onrender.com` appartiennent tous deux au site `onrender.com` → la requête est **same-site**, le cookie `lax` est bien envoyé, même en `fetch` avec `credentials: "include"`. CORS reste nécessaire (origines différentes) → `WEB_ORIGIN=https://app.onrender.com`.

> ⚠️ Si tu poses plus tard un **custom domain** (`app.mondomaine.com` + `api.mondomaine.com`), ça reste same-site (même eTLD+1) → toujours OK. Évite en revanche `www.mondomaine.com` pour le front et `api.autredomaine.com` pour l'API (cross-site → le cookie lax ne serait plus envoyé ; il faudrait `sameSite=none; secure`).

## Étapes pas à pas (Render + Neon)

### 1. Base Neon

1. neon.com → **New project** → région EU proche de Render (ex. `frankfurt`).
2. Récupère la **connection string** (onglet Connect) : `postgresql://user:pass@ep-xxx.eu-central-1.aws.neon.tech/dbname?sslmode=require`.
3. Neon scale-to-zero après 5 min → le **cold start de la base** ajoute ~1 s à la première requête. C'est le prix du gratuit ; une « always-on » tiny instance existe côté payant si ça gêne.

### 2. API sur Render

1. render.com → **New → Web Service** → connecte le repo GitHub.
2. **Root Directory** : `apps/api` — Render détecte `apps/api/Dockerfile` (multi-étapes : install → build → runtime non-root, `prisma migrate deploy` au boot).
3. Variables d'environnement :
   - `NODE_ENV=production`
   - `DATABASE_URL` = connection string Neon (⚠️ Neon utilise `-pooler` dans l'host : garde-le, il gère le pooling serverless)
   - `WEB_ORIGIN=https://ton-app.onrender.com` (URL exacte du front, https)
   - `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` : 32+ caractères aléatoires (`openssl rand -hex 32`)
   - `LLM_PROVIDER=openai-compatible`, `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL_GENERATION`, `LLM_MODEL_GRADING`
   - `LLM_DAILY_CALL_CAP=500` (protection coût)
   - `ANON_ATTEMPT_RETENTION_DAYS=365`
   - `PORT` est injecté par Render (l'API écoute déjà sur `PORT`).
4. **Migrations** : automatiques au boot (`prisma migrate deploy` dans le Dockerfile).
5. **Seed** (technologies de référence) : **automatique au boot** — le CMD du Dockerfile enchaîne `migrate deploy` puis `node dist/seed.js` (upsert idempotent par slug). Relance manuelle possible via Render Shell : `npx tsx prisma/seed.ts` ou `node dist/seed.js`.

### 3. Front + proxy sur Render (Web Service Docker)

1. **New → Web Service** → même repo.
2. **Root Directory** : `apps/web` — Render détecte `apps/web/Dockerfile` (build Vite → nginx).
3. Variable d'environnement : `API_UPSTREAM=https://ton-api.onrender.com` (lu par `nginx.conf` au démarrage du conteneur).
4. L'URL obtenue : `https://ton-app.onrender.com` → même origine que `/api/*` → c'est aussi ta `WEB_ORIGIN`.
5. Le SPA fallback (`try_files … /index.html`) est déjà dans `nginx.conf`.

### 4. Variables front

`apiFetch` appelle l'API en **chemin relatif** `/api/v1` (pas de `VITE_API_URL`). Conséquences :

- **Static Site seul** : les requêtes `/api/v1/*` tomberaient sur le CDN statique → 404. Il faut un proxy.
- **Recommandé — un seul domaine** : déploie le **Dockerfile web** (`apps/web/Dockerfile` + `nginx.conf`) comme **Web Service Render** (pas Static Site). Il sert le front ET proxifie `/api/` vers `API_UPSTREAM=https://ton-api.onrender.com`. Un seul domaine `ton-app.onrender.com` → même origine, **pas de souci CORS ni de cookie cross-origin**, et `WEB_ORIGIN` devient `https://ton-app.onrender.com`.
  - Build Render : Dockerfile `apps/web/Dockerfile`, variable `API_UPSTREAM=https://ton-api.onrender.com`.
- Alternative Static Site : ajouter un proxy devant (Cloudflare Worker / Caddy) — plus de config, déconseillé pour un MVP.

### 5. Vérifications post-déploiement

- `GET https://ton-api.onrender.com/api/v1/health` → `{"status":"ok","db":"up"}`
- Inscription → login → création de test (vérifie que le quota LLM journalier et le cold start Neon ne bloquent pas)
- Sleep Render : ping quotidien avec cron-job.org (gratuit) sur `/api/v1/health` pour éviter le cold start pendant la journée — ou accepte ~50 s de réveil.

## Cron de purge (intégré)

La purge des tentatives anonymes (`ANON_ATTEMPT_RETENTION_DAYS`) est **planifiée dans l'API** via `node-cron` : exécution quotidienne à 3 h 00 (heure du serveur). Aucune action externe requise. Le script manuel reste dispo : `pnpm --filter @leveldev/api purge:anon` (ou `node dist/scripts/purge-anon-attempts.js` dans le conteneur).

## Checklist avant mise en ligne

- [ ] `NODE_ENV=production` (cookies `secure`, validation des secrets au boot — l'API **refuse de démarrer** si un secret est vide/par défaut)
- [ ] `WEB_ORIGIN` = URL HTTPS exacte du front
- [ ] `DATABASE_URL` Neon (jamais localhost)
- [ ] `LLM_DAILY_CALL_CAP` réglé selon ton quota provider
- [ ] Secrets JWT ≥ 32 caractères, non dev
- [ ] Quotas `/tests` : `QUOTA_PRACTICE_PER_DAY`, `QUOTA_RECRUITER_PER_DAY`
- [ ] Test d'inscription + génération + passage de test en conditions réelles

## Limites des offres gratuites à connaître

- **Render API free** : sleep après ~15 min → cold start 30–60 s ; 512 Mo RAM (le build passe, le runtime Node tient) ; bande passante et minutes de build incluses mais plafonnées.
- **Neon free** : scale-to-zero après 5 min → +~1 s sur la première requête DB ; 100 CU-h/mois ≈ ~400 h de compute 0.25 CU — suffisant pour un MVP à faible trafic ; au-delà, la base est **suspendue jusqu'au mois suivant** (pas de suppression de données).
- **Quota LLM** : free tiers (Gemini ~ RPM limités) → `LLM_DAILY_CALL_CAP` protège ; surveille le dashboard du provider.
- **Pas de filesystem persistant** → tout est en base, OK.
- **Render free web service** : pas de custom domain sur l'instance free (utilise `*.onrender.com`, ou passe au plan Hobby à ~7 $/mois pour un domaine custom).
