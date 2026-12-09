# Free public deployment (no credit card)

This is the path to a Sathi instance that works from any device on the internet
without your PC being on, using only free plans:

| Piece | Service | Cost | Card needed |
| --- | --- | --- | --- |
| App + API + web + media route | [Render](https://render.com) free web service | $0 | No |
| PostgreSQL database | [Neon](https://neon.tech) free plan | $0 | No |
| HTTPS + domain | `https://sathi-xxxx.onrender.com` | $0 | No |
| Uploaded media | `MediaObject` table inside Postgres | $0 | No |

`render.yaml` in the repository root describes the whole deployment, so Render
can create it in one click.

## Honest limits of the free plan

- **The app sleeps after 15 minutes without traffic.** The next visit takes
  30–60 seconds to wake it. Everything else is normal afterwards. Step 5 keeps
  it awake for free.
- **750 free instance hours per month** on Render — one always-on service is
  ~730 hours, so keep a single service.
- **Neon free**: 0.5 GB storage and a small compute unit. Plenty for testing.
- **Uploads are limited to 25 MB** while media lives in the database
  (`MEDIA_STORAGE=db`). Local and VPS/Docker installs keep the 80 MB limit.
- **Media is not a CDN.** Images and reels are streamed from the API. Fine for
  testing; move to Cloud Storage + a VPS before a real launch.
- Render's free filesystem is ephemeral, which is exactly why uploads go to
  Postgres here. The demo images shipped in `server/uploads/seed` are served
  from the deployed code, so the seeded feed always looks complete.

## 1. Put the code on GitHub

Only needed once. A private repository is fine — Render can read it after you
install the Render GitHub app.

```powershell
git init
git add .
git commit -m "Sathi 1.1.2"
gh repo create sathi --private --source . --remote origin --push
```

## 2. Create the free database (Neon)

1. Open <https://console.neon.tech> and sign in with GitHub (no card).
2. **Create project** → name `sathi`, region **Singapore** (closest to Nepal).
3. Copy the **connection string**. It looks like:

   ```
   postgresql://neondb_owner:xxxx@ep-cool-name-ap-southeast-1.aws.neon.tech/neondb?sslmode=require
   ```

4. Keep it for the next step. Useful Neon settings: enable **Scale to zero**
   (default) and leave the pooled connection off — the API uses a single pool of
   five connections.

## 3. Deploy on Render

1. Open <https://dashboard.render.com> and sign in with GitHub (no card).
2. **New → Blueprint**.
3. Choose the repository you pushed. Render finds `render.yaml`.
4. It asks for **DATABASE_URL** → paste the Neon string from step 2.
5. **Apply**. The first build takes 5–10 minutes (installs dependencies,
   builds the API and the React app, generates the Postgres Prisma client).
6. When the deploy is live, open the URL shown at the top, e.g.
   `https://sathi-a1b2.onrender.com`. The demo accounts exist after the first
   start:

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

## 4. Allow Google sign-in from the new URL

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

## 5. Keep the app awake (optional, free)

Render sleeps after 15 minutes idle. A free uptime pinger removes the cold
start:

1. Create a free account at <https://cron-job.org> (no card).
2. New cron job → URL `https://YOUR-APP.onrender.com/api/health` → every
   **10 minutes**.

## 6. Build the public APK (1.1.2)

The APK must point at the new URL, not the tunnel:

```powershell
# 1. Point the native build at the public API
$env:VITE_NATIVE_API_URL = "https://YOUR-APP.onrender.com/api"

# 2. Build + sync + sign
powershell -ExecutionPolicy Bypass -File scripts\build-online-apk.ps1 -Version 1.1.2
```

Then install `release/sathi-1.1.2-online.apk` on a phone using mobile data and
check: register/login, upload a photo, send a message, open the wallet.

The APK is also downloadable from the deployed site at
`https://YOUR-APP.onrender.com/download/sathi.apk` when the file exists in
`release/`.

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| First request takes ~1 minute | Free service was asleep. Expected; see step 5. |
| `Application failed to respond` on first deploy | Build still running, or the start command failed. Open **Logs** in Render. |
| `Can't reach database server` | `DATABASE_URL` missing `?sslmode=require`, or Neon project is suspended (open the Neon console once). |
| Google: "origin not registered" | Step 4 not done, or you opened a different URL (e.g. the old tunnel). |
| Google: "Access blocked" | Consent screen is in Testing and the account is not a test user. |
| Uploads fail above 25 MB | Expected in `MEDIA_STORAGE=db` mode. |
| Images in old posts are broken | Those files were uploaded to the previous host's disk. Re-upload, or move media to Cloud Storage. |

## When you outgrow the free plan

The same codebase runs on a VPS with Docker Compose and Caddy
(`docs/VPS_DEPLOY.md`). On a VPS set `MEDIA_STORAGE=local` (or configure
`GCS_BUCKET`), use the bundled Postgres, and the app has no sleep, no 25 MB
upload cap and no 0.5 GB database limit.
