# Public online instance

The app points at the always-on Render instance, so it works from any network (Wi-Fi or
mobile data) without the development PC running:

| | |
| --- | --- |
| Web app / API | `https://sathi-r34l.onrender.com` |
| APK download | `https://sathi-r34l.onrender.com/download/sathi.apk` |
| Deployment guide | [RENDER_FREE_DEPLOY.md](RENDER_FREE_DEPLOY.md) |

The free Render instance sleeps after 15 minutes without traffic, so the first visit can
take ~1 minute to wake. Uploaded media is stored in the Neon Postgres database
(`MediaObject` table, `MEDIA_STORAGE=db`) because Render's free filesystem is ephemeral.

## Rebuilding the Android app against the public API

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-online-apk.ps1 -ApiUrl https://sathi-r34l.onrender.com
```

This builds the web bundle with `VITE_NATIVE_API_URL`, syncs Capacitor, and produces the
signed release APK and AAB.

## Verify

```powershell
curl https://sathi-r34l.onrender.com/api/health
```

Expected: `ok: true`, `database: "postgresql"`, `storage: "db"`.

Then open the app and sign in with your Sathi account. Accounts are created by signing up
in the app; administrators can manage members from `/admin`.

## Local network fallback

For local development against a PC on the same Wi-Fi, run `npm run dev` and build the
debug APK with the LAN API URL (see [ANDROID_BUILD.md](ANDROID_BUILD.md)). The old
localtunnel scripts under `scripts/` are development helpers only and are not used by the
published app.
