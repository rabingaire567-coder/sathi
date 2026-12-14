# Free public deployment (no credit card)

This is the path to a Sathi instance that works from any device on the internet
without your PC being on, using only free plans:

| Piece | Service | Cost | Card needed |
| --- | --- | --- | --- |
| App + API + web + media route | [Render](https://render.com) free web service | $0 | No |
| PostgreSQL database | Render free Postgres (256 MB) | $0 | No |
| HTTPS + domain | `https://sathi-xxxx.onrender.com` | $0 | No |
| Uploaded media | `MediaObject` table inside Postgres | $0 | No |

`render.yaml` in the repository root describes the whole deployment: one web
service plus one free database. Render reads it and creates both.

## Honest limits of the free plan

- **The app sleeps after 15 minutes without traffic.** The next visit takes
  30–60 seconds to wake it. Everything else is normal afterwards. Step 4 keeps
  it awake for free.
- **750 free instance hours per month** on Render — one always-on service is
  ~730 hours, so keep a single service.
- **The free database expires 30 days after creation** and is limited to
  256 MB. Before it expires, either upgrade that database ($7/month) or create a
  free [Neon](https://neon.tech) project and change `DATABASE_URL`. Everything
  else (accounts, posts, coins) lives in that database.
- **Large videos upload in 4 MB chunks** while media lives in the database
  (`MEDIA_STORAGE=db`). Reels can be up to 1 minute, videos up to 10 minutes,
  and a single file can be up to 512 MB (subject to free database space).
  Files are streamed back with HTTP range support so mobile players can seek.
  Local and VPS/Docker installs keep the simple 80 MB single-request limit.
- **Media is not a CDN.** Images and videos are streamed from the API. Fine for
  testing; move to Cloud Storage + a VPS before a real launch.
- Render's free filesystem is ephemeral, which is why uploads go to Postgres.
  The demo images in `server/uploads/seed` are served from the deployed code, so
  the seeded feed always looks complete.

## 1. Code on GitHub

The repository is already public:
<https://github.com/rabingaire567-coder/sathi>

Any push to `main` triggers a new deploy (`autoDeploy: true`).

## 2. Deploy on Render

The current instance was created through the Render API:

| Resource | Name | Plan / region | Notes |
| --- | --- | --- | --- |
| Web service | `sathi` | free / Singapore | `https://sathi-r34l.onrender.com` |
| Postgres | `sathi-db` | free / Singapore | `DATABASE_URL` is set on the service |

To recreate it from scratch on a new account:

1. Sign in at <https://dashboard.render.com> (GitHub, Google or email — no card).
2. **New → Blueprint** and choose the `sathi` repository.
3. Render reads `render.yaml`, shows one web service and one database.
4. Click **Apply**. The first build takes 5–10 minutes.

The demo accounts exist after the first start:

| Role | Email | Password |
| --- | --- | --- |
| Creator | `rabin@sathi.app` | `Sathi@123` |
| Admin | `admin@sathi.app` | `Admin@123` |
| Member | `sita@sathi.app` | `Sathi@123` |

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

## 4. Keep the app awake (optional, free)

Render sleeps after 15 minutes idle. A free uptime pinger removes the cold
start:

1. Create a free account at <https://cron-job.org> (no card).
2. New cron job → URL `https://YOUR-APP.onrender.com/api/health` → every
   **10 minutes**.

## 5. Build the public APK

The APK must point at the public URL, not a tunnel:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build-online-apk.ps1 `
  -ApiUrl https://YOUR-APP.onrender.com -Version 1.2.0
```

That produces `release/sathi-1.2.0-online.apk` (versionCode 15) and copies it to
the Desktop. Install it on a phone using mobile data and check: login, upload a
photo, upload a 1-minute reel, send a message, open the wallet.

Publish it for testers with a public GitHub release:

```powershell
gh release create v1.2.0 release/sathi-1.2.0-online.apk release/sathi-1.2.0-online.aab `
  --title "Sathi 1.2.0" --notes "Follower and following lists, smoother video playback, Jobs and freelancer shortcuts, admin notifications and account restrictions, and Android notification-tray alerts. API: https://YOUR-APP.onrender.com"
```

Then share the asset link:
`https://github.com/rabingaire567-coder/sathi/releases/download/v1.2.0/sathi-1.2.0-online.apk`

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| First request takes ~1 minute | Free service was asleep. Expected; see step 4. |
| `Application failed to respond` on first deploy | Build still running, or the start command failed. Open **Logs** in Render. |
| `Can't reach database server` | Database deleted/expired, or `DATABASE_URL` points at a removed instance. |
| `The database is already in sync` on every start | Normal; `prisma db push` is idempotent. |
| Google: "origin not registered" | Step 3 not done, or you opened a different URL. |
| Google: "Access blocked" | Consent screen is in Testing and the account is not a test user. |
| Very large uploads fail above 512 MB | Per-file cap in `MEDIA_STORAGE=db` mode. The free database also has finite space. |
| Upload stops partway | The composer retries each 4 MB piece twice. Tap retry; the completed pieces are kept for 24 hours. |
| Story video does not play | Install 1.2.0 or newer. Older clients stored story videos in the photo field; the API now converts them, but the viewer also needs the new build. |
| No notification on the phone | Allow notifications when the app asks after sign-in (Android 13+). Notifications arrive while Sathi is running or recently backgrounded. |
| Images in old posts are broken | Those files were uploaded to the previous host's disk. Re-upload, or move media to Cloud Storage. |

## When you outgrow the free plan

The same codebase runs on a VPS with Docker Compose and Caddy
(`docs/VPS_DEPLOY.md`). On a VPS set `MEDIA_STORAGE=local` (or configure
`GCS_BUCKET`), use the bundled Postgres, and the app has no sleep, no upload
cap and no free database size limit.
