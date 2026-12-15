# Deployment guide

Sathi is one Node process (API + built web app) plus PostgreSQL. The supported
production setup is Docker Compose on a VPS with Caddy for HTTPS.

**For the full step-by-step server setup, see [VPS_DEPLOY.md](./VPS_DEPLOY.md).**

## Architecture

```text
Browser / Android APK
        |
        v
   Caddy :443  (automatic HTTPS, WebSocket proxy)
        |
        v
   Sathi API :8080  (Express + Socket.IO + web/dist + /media)
        |
        v
   PostgreSQL :5432
```

Uploads are stored in the `sathi_uploads` Docker volume. The database is in the
`sathi_db-data` volume. Neither is exposed to the internet.

## Local vs production

| | Local development | Production |
| --- | --- | --- |
| Database | SQLite (`server/prisma/dev.db`) | PostgreSQL |
| Schema | `prisma/schema.prisma` | `prisma/schema.postgres.prisma` |
| Schema updates | `npm run db:push` | `prisma migrate deploy` (automatic on container start) |
| Web | Vite dev server `:5173` | Built into the API image |
| Media | `server/uploads` | `sathi_uploads` volume |
| HTTPS | none | Caddy + Let's Encrypt |

The Postgres schema is generated from the same models by
`server/scripts/make-postgres-schema.cjs`, so the two cannot drift.

## Database migrations

The initial migration is checked in at
`server/prisma/migrations/0001_init/migration.sql`.

- The Docker image applies it automatically with `prisma migrate deploy` before
  the API starts.
- For a new schema change: update `schema.prisma`, regenerate the Postgres
  schema, create a migration, and commit it.

```bash
cd server
node scripts/make-postgres-schema.cjs
npx prisma migrate diff \
  --from-migrations prisma/migrations \
  --to-schema-datamodel prisma/schema.postgres.prisma \
  --shadow-database-url "$SHADOW_DATABASE_URL" \
  --script -o prisma/migrations/0002_change/migration.sql
```

For a fresh production database, the container applies `0001_init` on first
boot. For an existing database created earlier with `prisma db push`, baseline
the migration table once instead of re-running the initial SQL.

## Seed data

The starter dataset is optional in production:

```bash
cd /opt/sathi/deploy
docker compose exec api npm run db:seed -w server
```

This **resets all data**. Run it once on a fresh database, never after real users sign
up. On hosts that restart the seed on every boot, set `SEED_ONLY_IF_EMPTY=1` so a
populated database is skipped.

## Money loaders

Coins are sold for cash by approved money loaders. There is no payment gateway.

1. A user applies at `POST /api/loader/apply`.
2. An admin approves them at `PATCH /api/admin/loaders/:id` and sets the wholesale and
   retail rates per 100 coins.
3. The admin gives stock at `POST /api/admin/loaders/:id/stock`, which records the amount
   the loader owes.
4. The loader sells coins at `POST /api/loader/sell`.
5. Cash settlements are recorded at `POST /api/admin/loader-settlements`.

The owner's revenue is the total of paid and delivered loader orders. No API keys or
merchant account are needed.

## Android

Build the APK against the permanent HTTPS URL:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-online-apk.ps1 -ApiUrl https://YOUR_DOMAIN
```

The web app uses same-origin `/api`; the Android WebView uses the absolute
`VITE_NATIVE_API_URL` baked in at build time.

The VPS Docker Compose stack is the supported production target; see
[VPS_DEPLOY.md](VPS_DEPLOY.md).

## Production checklist

- [ ] Strong `JWT_SECRET` (48+ random bytes)
- [ ] Strong `POSTGRES_PASSWORD` (letters and numbers only in the compose URL)
- [ ] Approve money loaders manually and review stock/settlements
- [ ] Google OAuth origin set to the production domain
- [ ] HTTPS certificate issued by Caddy
- [ ] Nightly `pg_dump` + uploads backup copied off the server
- [ ] Firewall allows only 22, 80, 443
- [ ] Play Store build uses Google Play Billing for digital goods
