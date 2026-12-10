# Online demo build (works on any network)

> **New (1.1.2):** the app now points at a free always-on Render instance,
> `https://sathi-r34l.onrender.com`. The tunnel described below is kept only as a
> local fallback. See `docs/RENDER_FREE_DEPLOY.md` for the public deployment.

The LAN APK only works on the same Wi-Fi as the development PC. For a build that works
on mobile data and on other people's phones, the backend is exposed through a public
HTTPS tunnel and the app is compiled with that URL.

This build uses **localtunnel** with a fixed subdomain, because some mobile networks
in Nepal cannot reach `*.trycloudflare.com`, and the SSH-based alternatives dropped
their connections. The fixed name means the APK keeps working when the tunnel process
restarts. A normal browser visiting the URL sees localtunnel's one-time "Tunnel website
ahead" warning; the app's WebView identifies itself as `SathiApp/1.0 (Android)`, so the
app never sees that page.

> **Trade-off:** the backend still runs on this PC. The app works only while the PC is
> awake, the API is running, and the tunnel process is alive. The **Sathi Demo Keep
> Alive** scheduled task checks every 5 minutes and restarts either process, reclaiming
> `sathidemo.loca.lt`. For a permanent app, deploy the API to a real host
> (`docs/DEPLOYMENT.md`) and rebuild once with that domain.

## Current build

| | |
| --- | --- |
| API | `https://sathidemo.loca.lt/api` |
| APK download | `https://sathidemo.loca.lt/download/sathi.apk` |
| APK | `release/sathi-1.1.1-online.apk` |
| Copy | `Sathi-1.1.1.apk` in the repo root and on the Desktop |
| Version | 1.1.1 (versionCode 6) |

> If the PC sleeps or restarts, the keep-alive task restores the API and tunnel within
> five minutes. If the fixed subdomain cannot be reclaimed, the task leaves the tunnel
> down and retries on the next run rather than pointing the app at a random URL.

## Start the backend and tunnel

```powershell
# 1. API
cd sathi
npm start

# 2. Tunnel (new window)
powershell -ExecutionPolicy Bypass -File scripts/start-tunnel.ps1
```

The script downloads `cloudflared` on first use (to
`%LOCALAPPDATA%\SathiTools`), starts a quick tunnel to `http://localhost:4000`, and
prints the public URL.

## Point the backend at the tunnel

```powershell
powershell -ExecutionPolicy Bypass -File scripts/point-to-tunnel.ps1 -Url https://xxxx.trycloudflare.com
```

This updates `server/.env` (`PUBLIC_URL`, `APP_URL`, `CORS_ORIGINS`), restarts the API
and checks `/api/health` through the tunnel. It keeps links and notifications pointing at
the public URL.

## Rebuild the APK against the tunnel

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-online-apk.ps1 -ApiUrl https://xxxx.trycloudflare.com
```

It builds the web bundle with `VITE_NATIVE_API_URL`, syncs Capacitor, builds the debug
APK, release APK and AAB, verifies nothing (signing is applied by Gradle), and copies
`Sathi-1.1.1.apk` to the repo root and Desktop. It retries Gradle packaging because
OneDrive occasionally locks the output folders (the build directory is a junction to
`%TEMP%\opencode\sathi-android-build` to avoid that).

## Verify

From any network (phone on mobile data):

```
https://xxxx.trycloudflare.com/api/health
```

Expected:

```json
{"ok":true,"service":"sathi-api","version":"1.4.0","payments":"money-loader", ...}
```

Then open the app and sign in with `rabin@sathi.app` / `Sathi@123`.

## Limits and safety

- **PC must stay on.** Sleep, shutdown or closing the tunnel kills the app's backend.
- **URL changes** every time `cloudflared` restarts. Re-run the two scripts and rebuild
  the APK, or share the new URL only if you rebuild.
- **Demo data is public.** Anyone with the URL can reach the API and the seeded
  accounts. Do not put real personal data in this database. Change the demo passwords
  or stop the tunnel when you are finished.
- **Coins are cash-based.** There is no payment gateway in the demo. An approved money
  loader credits coins after taking cash; treat loader stock and settlements as test data.
- The tunnel carries HTTPS end-to-end; the app's WebView talks to it over TLS, so no
  cleartext is needed for this build.

## When you are ready for a real deployment

1. Deploy the API over HTTPS (`docs/DEPLOYMENT.md`) and set `PUBLIC_URL` / `APP_URL`
   to that domain.
2. Build once:
   ```powershell
   $env:VITE_NATIVE_API_URL="https://api.yourdomain.com/api"
   npm run build -w web
   npx cap sync android
   cd web/android; .\gradlew.bat bundleRelease
   ```
3. Remove `android:usesCleartextTraffic="true"` and the `192.168.1.72` navigation
   entry, bump `versionCode`, and upload the AAB.
