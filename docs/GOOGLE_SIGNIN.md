# Google Sign-In setup

Sathi uses **Google Identity Services** on the web and the **native Google account
picker** on Android. Both return a signed Google **ID token**, which the backend
verifies with Google's public keys before issuing a normal Sathi JWT. No client secret
is stored in the app or the server.

## 1. Google Cloud Console

Project: any project in <https://console.cloud.google.com>. Configure the OAuth consent
screen once (**APIs & Services → OAuth consent screen**):

- User type: **External**
- App name: `Sathi`, support email, developer email
- Scopes: `openid`, `email`, `profile`
- While the app is in **Testing**, add every Google account that will sign in under
  **Test users** (up to 100). Publish the app to allow any Google account.

### Web application client (required)

**APIs & Services → Credentials → Create credentials → OAuth client ID → Web application**

- Name: `Sathi Web`
- Authorized JavaScript origins:
  - `http://localhost:4000`
  - `http://localhost:5173` (only if you run `npm run dev`)
  - `https://sathidemo.loca.lt`
  - `https://sathi-r34l.onrender.com` (free public instance)
  - plus your production domain, e.g. `https://sathi.com.np`
- Authorized redirect URIs: leave empty (ID-token flow)

Copy the **Client ID**. It ends with `.apps.googleusercontent.com`.

### Android client (required for the native picker)

**Create credentials → OAuth client ID → Android**

- Name: `Sathi Android`
- Package name: `np.com.sathi.app`
- SHA-1 certificate fingerprint:

```
57:70:F2:49:43:C1:42:0E:D0:D1:46:47:D4:03:06:D7:95:8B:C3:75
```

That is the fingerprint of the release keystore in
`web/android/keystore/sathi-release.keystore`. Debug builds use a different key; add a
second Android client with this SHA-1 if you want Google sign-in in debug builds:

```
72:2C:E7:7B:C7:27:D8:E5:22:A8:80:76:C4:02:D6:C5:1E:41:A6:A3
```

Verify the fingerprint any time:

```powershell
keytool -printcert -jarfile "release/sathi-1.0.3-online.apk"
```

### Play App Signing

If you enable **Play App Signing**, Google re-signs your app. Add the
**App signing key certificate SHA-1** from Play Console → **Test and release → App
integrity** as an additional Android OAuth client, otherwise native sign-in fails on
builds installed from Play.

## 2. Server configuration

Put the **Web** client ID in `server/.env`:

```env
GOOGLE_CLIENT_ID="1234567890-abc123.apps.googleusercontent.com"
```

Comma-separate several web client IDs if needed:

```env
GOOGLE_CLIENT_ID="id-one.apps.googleusercontent.com,id-two.apps.googleusercontent.com"
```

Restart the API. The app reads the client ID from `GET /api/auth/google/config` at
runtime, so **no APK rebuild is required** when the ID changes.

Check it:

```powershell
Invoke-RestMethod http://localhost:4000/api/auth/google/config
# { "enabled": true, "clientId": "…apps.googleusercontent.com" }
```

## 3. How the flow works

1. The user taps **Continue with Google**.
2. **Web:** Google Identity Services opens the Google OAuth popup and returns an access
   token (scope `openid email profile`).
   **Android:** the native account picker returns a signed ID token to the app.
3. The app posts `{ accessToken }` (web) or `{ idToken }` (Android) to
   `POST /api/auth/google`.
4. The server validates the credential with Google:
   - **ID token:** signature, issuer, expiry and audience via `google-auth-library`.
   - **Access token:** Google's `tokeninfo` endpoint, checking that `aud` is one of the
     configured client IDs and the token is still live.
   Both paths require `email_verified`.
5. The server then:
   - signs in the existing user linked to that Google account or email,
   - or creates a new account with a unique handle and the Google avatar.
6. The server returns the normal Sathi JWT. Password accounts and Google accounts can
   share the same email; the first Google sign-in links them.

## 4. Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| Web button missing, or “origin is not allowed” | The page origin is not in **Authorized JavaScript origins**. Add the exact origin (scheme + host + port) and wait a few minutes. |
| `Google sign-in is not set up yet` | `GOOGLE_CLIENT_ID` is empty or the API was not restarted. |
| Native picker: “No credentials available” / error 10 | Android OAuth client missing, wrong package name, or SHA-1 mismatch. |
| `This email is already linked to a different Google account` | An account with that email is linked to another Google `sub`. Use the original Google account or change the email on the existing account. |
| `Your Google email address is not verified` | The Google account has no verified email; use a different account. |
| Works on web, fails in the APK | The APK must include the Google plugin build (1.0.1+). Reinstall the latest APK. |

## 5. Security notes

- The server never trusts the client's name/email/avatar fields; everything comes from
  the verified token payload.
- Google-only accounts get a random password hash, so password login cannot be used
  against them.
- Keep `GOOGLE_CLIENT_ID` public — it is not a secret. Never put a **client secret** in
  the app.
