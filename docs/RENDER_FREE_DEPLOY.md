# Free public deployment (no credit card)

This is the path to a Sathi instance that works from any device on the internet
without your PC being on, using only free plans:

| Piece | Service | Cost | Card needed |
| --- | --- | --- | --- |
| App + API + web + media route | [Render](https://render.com) free web service | $0 | No |
| PostgreSQL database | [Neon](https://neon.com) Free (1 GB per project) | $0 | No |
| HTTPS + domain | `https://sathi-xxxx.onrender.com` | $0 | No |
| Uploaded media | `MediaObject` table inside Postgres | $0 | No |

`render.yaml` in the repository root describes the web service. The database is
separate: create a free Neon project and set `DATABASE_URL` on Render.

## Honest limits of the free plan

- **The app sleeps after 15 minutes without traffic.** The next visit takes
  30–60 seconds to wake it. Everything else is normal afterwards. Step 4 is
  optional; see the Neon compute warning there.
- **750 free instance hours per month** on Render — one always-on service is
  ~730 hours, so keep a single service.
- **Database: Neon Free.** 1 GB storage per project, no credit card, no expiry
  and no inactivity deletion. If storage or the monthly compute/transfer
  allowance runs out, writes or compute pause; the data is kept. Idle compute
  sleeps after ~5 minutes and wakes on the next query. Limits (checked Dec 2026):
  100 compute-hours and 5 GB network transfer per project per month. Videos are
  streamed from the database, so heavy viewing counts toward the 5 GB.
- **The old Render Postgres is temporary.** It expires 30 days after creation
  (9 Jan 2027 for the current instance) and Render deletes it after a 14-day
  grace period. Do not put new data there; the app has used Neon since
  14 Dec 2026. Keep the old database only as a read-only fallback until then.
- **Large videos upload in 4 MB chunks** while media lives in the database
  (`MEDIA_STORAGE=db`). Reels can be up to 1 minute, videos up to 10 minutes,
  and a single file can be up to 512 MB (subject to free database space).
  Files are streamed back with HTTP range support so mobile players can seek.
  Local and VPS/Docker installs keep the simple 80 MB single-request limit.
- **Media is not a CDN.** Images and videos are streamed from the API. Fine for
  testing; move to Cloud Storage + a VPS before a real launch.
- Render's free filesystem is ephemeral, which is why uploads go to Postgres.
  The seed images in `server/uploads/seed` are served from the deployed code, so an
  initial feed has sample media.

## 1. Code on GitHub

The repository is already public:
<https://github.com/rabingaire567-coder/sathi>

Any push to `main` deploys automatically while Render's GitHub app is connected
(`autoDeploy: true`). If a push never appears under **Deploys**, open the service
and use **Manual Deploy → Deploy latest commit**; check that the repository has a
Render webhook under GitHub → Settings → Webhooks.

## 2. Deploy on Render

The current instance was created through the Render API:

| Resource | Name | Plan / region | Notes |
| --- | --- | --- | --- |
| Web service | `sathi` | free / Singapore | `https://sathi-r34l.onrender.com` |
| Database (live) | `sathi_live` in Neon project `sweet-field-22177202` | free / Singapore | `DATABASE_URL` points here since 14 Dec 2026 |
| Database (rollback) | `neondb` in the same project | free / Singapore | interim restore; safe to delete once stable |
| Old Render Postgres | `sathi-db` | free / Singapore | expires 9 Jan 2027, deleted ~23 Jan 2027 |

To recreate the web service from scratch on a new account:

1. Sign in at <https://dashboard.render.com> (GitHub, Google or email — no card).
2. Create a free Neon project at <https://neon.com> in Singapore
   (`aws-ap-southeast-1`) and copy the connection string.
3. **New → Blueprint** and choose the `sathi` repository.
4. Render reads `render.yaml`, shows one web service, and asks for `DATABASE_URL`.
5. Paste the Neon URL and click **Apply**. The first build takes 5–10 minutes.

On an empty database the first start creates the starter accounts and prints their
credentials to the Render deploy log. On a populated database `SEED_ONLY_IF_EMPTY=1`
skips the seed, so existing members are preserved. Sign in as the admin account to open
`/admin`, then change the starter passwords before inviting real members.

When the Prisma schema changes, push it before deploying — the start command does
not touch the schema:

```powershell
$env:DATABASE_URL = "postgresql://.../sathi_live?sslmode=require"
npm run db:push:postgres -w server
```

Then deploy. Keeping schema changes out of startup means an older release can
never wake up and stall on a Prisma data-loss prompt.

The API uses `RENDER_EXTERNAL_URL` automatically for `PUBLIC_URL`, CORS and
Socket.IO, so nothing has to be edited by hand.

Verify:

```powershell
curl https://YOUR-APP.onrender.com/api/health
```

`database` should say `postgresql`, `storage` should say `db`.

## 3. Allow Google sign-in from the new URL

The web app also works with email + password. To enable the Google button:

In **Google Cloud Console → APIs & Services → Credentials → Sathi Web (Web
application) → Authorized JavaScript origins**, add:

```
https://YOUR-APP.onrender.com
```

Save, wait 5–10 minutes, then test in an incognito window. Also check
**OAuth consent screen**:

- **Testing** → only the Gmail accounts listed under **Test users** can sign in.
- **In production** → any Google account can sign in. Your scopes
  (`openid email profile`) are non-sensitive, so publishing normally needs no
  Google review.

More detail: `docs/GOOGLE_SIGNIN.md`.

## 4. Keep the app awake (optional — watch Neon compute)

Render sleeps after 15 minutes idle. A free uptime pinger removes the cold
start, but `/api/health` also queries Neon, so a 24/7 pinger keeps both awake.
Neon Free includes 100 compute-hours per project per month; a 24/7 0.25-CU
database exhausts that in about 16 days, after which compute pauses until the
next month. The data stays safe.

Options:

- Accept the 30–60 second cold start (recommended for free).
- Ping only during the hours people actually use the app.
- If compute pauses, the app returns errors until the monthly reset; nothing is
  deleted.

## 5. Database backups

Neon Free has only a short restore window, so keep your own dumps:

| File | Size | Contents |
| --- | --- | --- |
| `Sathi Backups\sathi-render-2026-12-14-1537utc.dump` | 57 MB | current production data; matches `sathi_live` |
| `Sathi Backups\sathi-render-2026-12-14-1026.dump` | 121 MB | earlier snapshot; includes videos deleted later |

Create a new dump with PostgreSQL 16 tools:

```powershell
$env:NEON_URL = "postgresql://.../sathi_live?sslmode=require"
& "C:\path\to\pg16\bin\pg_dump.exe" --format=custom --no-owner --no-privileges `
  --file "Sathi Backups\sathi-$(Get-Date -Format yyyy-MM-dd-HHmm).dump" $env:NEON_URL
```

Restore into a new, empty database:

```powershell
& "C:\path\to\pg16\bin\pg_restore.exe" --dbname $env:NEON_URL `
  --no-owner --no-privileges --exit-on-error "Sathi Backups\sathi-....dump"
```

Never commit a dump or the connection string: dumps contain password hashes,
private messages and uploaded media.

## 6. Build the public APK

The APK must point at the public URL, not a tunnel:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build-online-apk.ps1 `
  -ApiUrl https://YOUR-APP.onrender.com -Version 1.3.1
```

That produces `release/sathi-1.3.1-online.apk` (versionCode 17) and copies it to
the Desktop. Install it on a phone using mobile data and check: login, upload a
photo, upload a 1-minute reel, send a message, open the wallet.

Publish it for testers with a public GitHub release:

```powershell
gh release create v1.3.1 release/sathi-1.3.1-online.apk release/sathi-1.3.1-online.aab `
  --title "Sathi 1.3.1" --notes "Profile photo now sits fully outside the cover, plus paid verification, Live rooms for Rising Creator members, Messenger-style chat with photos and voice notes, video compression, digital marketplace products, freelancer gigs with coin escrow, account deactivation/deletion, and production security hardening. API: https://YOUR-APP.onrender.com"
```

Then share the asset link:
`https://github.com/rabingaire567-coder/sathi/releases/download/v1.3.1/sathi-1.3.1-online.apk`

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| First request takes ~1 minute | Free service was asleep. Expected; see step 4. |
| `Application failed to respond` on first deploy | Build still running, or the start command failed. Open **Logs** in Render. |
| `Can't reach database server` | Neon project/database was deleted, the connection string was rotated, or `DATABASE_URL` still points at a removed Render Postgres. Check the value in Render → Environment. |
| The service hangs on "Application loading" after a schema change | The start command no longer runs `prisma db push`. Push the new schema yourself with `npm run db:push:postgres` before deploying; otherwise the old release can stall on a data-loss prompt. |
| Every request fails, then works next month | Neon Free monthly compute or transfer allowance was exhausted; compute pauses until reset. Data is kept. |
| Google: "origin not registered" | Step 3 not done, or you opened a different URL. |
| Google: "Access blocked" | Consent screen is in Testing and the account is not a test user. |
| Very large uploads fail above 512 MB | Per-file cap in `MEDIA_STORAGE=db` mode. The free Neon project also has 1 GB total. |
| Upload stops partway | The composer retries each 4 MB piece twice. Tap retry; the completed pieces are kept for 24 hours. |
| Story video does not play | Install 1.2.0 or newer. Older clients stored story videos in the photo field; the API now converts them, but the viewer also needs the new build. |
| No notification on the phone | Allow notifications when the app asks after sign-in (Android 13+). Notifications arrive while Sathi is running or recently backgrounded. |
| Images in old posts are broken | Those files were uploaded to the previous host's disk. Re-upload, or move media to Cloud Storage. |
| Videos stutter or stop | Media is streamed from Neon; free transfer is 5 GB/month. Move media to Cloud Storage or a VPS if traffic grows. |

## When you outgrow the free plan

The same codebase runs on a VPS with Docker Compose and Caddy
(`docs/VPS_DEPLOY.md`). On a VPS set `MEDIA_STORAGE=local` (or configure
`GCS_BUCKET`), use the bundled Postgres, and the app has no sleep, no upload
cap and no free database size limit.
