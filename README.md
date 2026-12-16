# Sathi — Nepal's creator & community super app

Sathi is a complete full-stack social and creator-economy product built to match the
34-screen design: a green, glassmorphic mobile-first app where people share posts and
reels, chat, join groups, hire freelancers, buy and sell, build agencies, send gifts,
track analytics, monetise and sell coins through approved **money loaders**.

The repository contains:

| App | Stack | Location |
| --- | --- | --- |
| API | Express 4 · TypeScript · Prisma 6 · SQLite (dev) / PostgreSQL (prod) · Socket.IO · Zod | `server/` |
| Web + Android | React 19 · Vite 6 · Tailwind 4 · React Query · Zustand · Capacitor 7 | `web/` |
| Android builds | Gradle · Capacitor · signed AAB/APK | `web/android/`, `release/` |

---

## What is implemented

**Social**
- Email/password auth with JWT, hashed passwords, rate limiting and persisted sessions.
- Google Sign-In on web and Android, with server-side ID-token/access-token verification
  and automatic account creation or linking.
- Feed with For you / Following / Latest, infinite scroll, post composer (text, photo,
  video, poll, article), likes, comments, shares, bookmarks and hashtags.
- Reels viewer (up to 1 minute), long videos (up to 10 minutes), photo/video stories,
  Explore grid and global search (people, posts, jobs, groups, products).
- Chunked video uploads: large files go up in 4 MB pieces and stream back with HTTP
  range support, so a 10 minute video does not need one huge request or a lot of RAM.
- Profiles with follow, friend requests, block, privacy settings and post grids.
- Friends, direct messages (real-time with Socket.IO), group chats, notifications.
- Groups with join/leave, posts and member lists.

**Creator economy**
- Creator analytics: views, profile views, likes, comments, shares, unique viewers,
  follower growth, gift coins, engagement rate, audience by district, top posts, content
  mix, previous-period deltas, 7/30/60/90-day and custom ranges, plus an agency-wide view
  for owners and managers.
- Monetization tiers with requirements, application flow, a 7-day reapply cooldown,
  cancellation while pending, and admin review with decision notes and tier choice.
- Gifts and coins: catalogue, send gifts on posts/profiles with an optional message,
  supporter leaderboard, coin ledger and custom amounts. Gift sends and coin transfers
  are idempotent, so a retry never charges twice.
- Wallet: balances, income sources, transaction history, bank/wallet withdrawals with a
  unique reference, reserved balance for pending payouts, and automatic refunds when a
  payout is rejected.
- Send coins to any member instantly with no fees; both sides see the transfer in their
  ledger and get a notification.
- Coins are bought from approved money loaders by scanning a payment QR outside the app; there is no payment gateway.
- Agency system: browse/create agencies, join requests, approve or reject members,
  promote managers, remove/leave/disband, weekly tasks, pooled points, claim threshold
  and an idempotent shared wallet with claim history.
- Freelancer studio: profile, skills, gigs, orders and earnings.
- Jobs: post a job, browse, filter, apply and review applicants.
- Marketplace: coin-priced listings with search, category/condition/location and price
  filters. Orders pay in coins with escrow — the buyer's coins are held until delivery is
  confirmed, then released to the seller. Buyers, sellers and admins can cancel, dispute,
  refund or release.
- Admin console: overview metrics, payouts with review notes, creator applications, agency verification,
  money-loader approvals, stock and settlements, listing reports and escrow disputes. A Ledger
  tab searches members, adjusts coins or NPR with a reason, manages the gift catalogue and
  shows an immutable audit trail of every money-moving admin action.

**Money loaders (QR-based, replaces the payment gateway)**
- The admin uploads Sathi's payment QR in the admin console. An approved loader scans it,
  pays outside the app and requests points — at most **5,000 points per request**, in steps
  of 100 — at the wholesale rate (NPR 320 per 100 points, i.e. NPR 3.20 per coin).
- Loader points are private and separate from personal coins. **1 point = 1 coin** credited
  to a buyer. Coins are sold to members at the fixed retail rate of **NPR 340 per 100 coins**
  (NPR 3.40 per coin). A loader who wants personal coins buys them from another loader.
- Each loader uploads their own payment QR and note. Members see the loader's rating and
  sales count only — never how many points the loader holds — pick an amount, scan, pay
  outside the app and send the request with the amount already filled in.
- The loader checks the payment and taps **Send**; the buyer's coins are credited instantly,
  and the buyer can rate the loader from 1 to 5 stars.
- Every point request, coin sale and cash settlement is recorded for reconciliation.
- No card details, wallets, passwords or API keys are involved.

---

## Quick start (web)

Requirements: **Node.js 20+** and npm.

```bash
cd sathi
npm install
npm run db:push     # create SQLite schema
npm run db:seed     # load starter data (set SEED_ONLY_IF_EMPTY=1 to skip populated DBs)
npm run dev         # API :4000 + Vite :5173
```

Open <http://localhost:5173>.

### Starter accounts

Running the seed script on an **empty** database creates the starter creator, member and
admin accounts. The seed prints their credentials to the server console the first time it
runs; use the account with the `admin` role to open `/admin`. On a populated database the
production start command sets `SEED_ONLY_IF_EMPTY=1`, so the seed is skipped and real
accounts are never touched. Change the admin password and sign-in credentials before
inviting real members.

### Production-style run (single port)

```bash
npm run build       # builds server + web
npm start           # Express serves the API and web/dist on :4000
```

Open <http://localhost:4000>. Unknown routes fall back to the SPA.

---

## Public online instance

Live, always-on public instance (free Render web service + free Neon Postgres):

| | |
| --- | --- |
| Web app | <https://sathi-r34l.onrender.com> |
| Android APK | <https://sathi-r34l.onrender.com/download/sathi.apk> |
| Version | 1.3.0 (versionCode 16) |
| Setup guide | [docs/RENDER_FREE_DEPLOY.md](docs/RENDER_FREE_DEPLOY.md) |

The APK is signed, bundled with its own web assets and talks to the public API, so it
works on mobile data anywhere; the PC does not need to be on. The free instance sleeps
after 15 minutes without traffic, so the first visit can take ~1 minute to wake.

### Video and story uploads

- **Reels:** up to **1 minute**.
- **Videos:** up to **10 minutes**.
- **Stories:** photo or video, up to 1 minute, gone after 24 hours.
- Large files upload in **4 MB pieces** (up to 512 MB per file) instead of one giant
  request, so a dropped mobile connection only retries the current piece. Media is
  streamed back with HTTP range support, which lets the player seek.
- Story videos now render and autoplay in the viewer. The API also accepts the old
  client shape where a story video was sent in the `image` field.
- Feed and reels coordinate playback: starting one video pauses the others, so two
  soundtracks never overlap when scrolling or skipping. Videos also show a play button,
  loading spinner and retry state before they start.

### Profiles, admin tools and phone notifications

- Tap **followers** or **following** on any profile to open a searchable list with
  follow/unfollow buttons, exactly like Instagram.
- Settings now has **Jobs** and **Hire a freelancer** shortcuts.
- Admins can send a notification to all members, creators or restricted accounts, or to
  one member from **Admin → Ledger**. Admins can also restrict an account for
  inappropriate activity; restricted members can still browse and read notifications but
  cannot post, message, follow or upload until the restriction is lifted. Both actions are
  written to the audit log.
- On Android, new messages and admin notices are posted to the phone's notification tray.
  Tapping one opens the right screen. Closed-app delivery needs FCM credentials (a later
  native step); notifications are delivered while the app is running or recently
  backgrounded.

Google sign-in on the web needs `https://sathi-r34l.onrender.com` in the OAuth client's
authorized JavaScript origins (see `docs/GOOGLE_SIGNIN.md`); email/password login works
without any Google setup. Public deployment details are in
[docs/ONLINE.md](docs/ONLINE.md) and [docs/RENDER_FREE_DEPLOY.md](docs/RENDER_FREE_DEPLOY.md).

---

## Money loaders

Coins are the in-app currency. Payments happen outside the app: the admin and each loader
display a payment QR, and the person paying sends a request with the amount filled in.

| Step | Who | Action |
| --- | --- | --- |
| 1 | User | Applies to become a money loader |
| 2 | Admin | Approves the loader, sets wholesale and retail rates |
| 3 | Admin | Uploads Sathi's payment QR and note in the admin console |
| 4 | Loader | Scans the QR, pays, uploads the payment screenshot, then requests up to 5,000 points (steps of 100) |
| 5 | Admin | Checks the screenshot and payment, then sends the points to the loader |
| 6 | Loader | Uploads their own payment QR and note for buyers |
| 7 | Buyer | Picks a loader and amount, taps the QR to zoom, pays, then sends the request |
| 8 | Buyer | Uploads the payment screenshot so the loader can check it |
| 9 | Loader | Checks the screenshot, taps **Send**, and the buyer receives coins |
| 10 | Buyer | Rates the loader 1–5 stars; rating and sales count are public |
| 11 | Admin | Records cash settlements in either direction |

Default rates: **NPR 320 per 100 points wholesale**, **NPR 340 per 100 coins retail**.
The loader keeps the difference (NPR 20 per 100 coins). Points and personal coins are separate balances, and a
loader must buy personal coins from another loader. No loader's point balance is public.

Payment QRs open full-screen when tapped so they are easy to scan or screenshot. Both
purchase flows require a payment screenshot, and the person releasing the coins can only
do so after it arrives. Each buyer can have one pending coin request, and each loader can
have one pending point request; finish or cancel it before starting another.

```powershell
# Run the full end-to-end loader test
powershell -ExecutionPolicy Bypass -File scripts/test-money-loader.ps1
```

The loader suite covers config, application, admin approval, points, selling, buyer
requests, screenshot proof, one-at-a-time enforcement, history and the oversell guard.
The QR flow was also tested end to end: admin payment QR, a 5,000-point request, points
delivered, a buyer purchase, screenshot checking, one-tap Send and a buyer rating, with
loader point balances hidden from the public directory.

---

## Android

The Capacitor project lives in `web/android`. App ID `np.com.sathi.app`, name **Sathi**,
version `1.3.0` (versionCode `16`). Google Sign-In is wired for both the native app and
the web build — see **[docs/GOOGLE_SIGNIN.md](docs/GOOGLE_SIGNIN.md)**.

Pre-built artifacts are in `release/`:

| File | Use |
| --- | --- |
| `sathi-1.3.0-online.apk` | Signed release APK bundled with the web build, pointing at the public Render API |
| `sathi-1.3.0-online.aab` | Same build as an app bundle |
| `sathi-1.3.0-online-debug.apk` | Debug-signed copy for test installs |

The APK is also served at <https://sathi-r34l.onrender.com/download/sathi.apk> and attached
to GitHub release `v1.3.0`. It works on mobile data anywhere; the PC does not need to be
on. The web assets are bundled, so web changes need a new APK for installed native users.
See [docs/ONLINE.md](docs/ONLINE.md) for the public online instance notes.

See **[docs/ANDROID_BUILD.md](docs/ANDROID_BUILD.md)** for the full build, signing,
deep-link, LAN and firewall instructions.

Important: without `VITE_NATIVE_API_URL`, the native build falls back to
`http://192.168.1.72:4000/api` (LAN only). Change `NATIVE_API_URL` in
`web/src/lib/api.ts` or pass `VITE_NATIVE_API_URL` before building.

---

## Documentation

| Guide | What it covers |
| --- | --- |
| [docs/ONLINE.md](docs/ONLINE.md) | Public online instance and network fallback notes |
| [docs/RENDER_FREE_DEPLOY.md](docs/RENDER_FREE_DEPLOY.md) | Free, no-card public deployment: Render + Neon + database media |
| [docs/GOOGLE_SIGNIN.md](docs/GOOGLE_SIGNIN.md) | Google OAuth clients, native picker, server config, troubleshooting |
| [docs/ANDROID_BUILD.md](docs/ANDROID_BUILD.md) | Toolchain paths, build commands, signing, deep link, LAN, firewall |
| [docs/PLAY_STORE.md](docs/PLAY_STORE.md) | Listing copy, graphics specs, content rating, data safety, upload checklist |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | PostgreSQL, HTTPS hosting, Nginx, production environment |
| [docs/PRIVACY_POLICY.md](docs/PRIVACY_POLICY.md) | Publishable privacy policy template |
| [docs/TERMS.md](docs/TERMS.md) | Publishable terms of service template |
| [release/store-assets/README.md](release/store-assets/README.md) | Screenshot/icon/feature-graphic inventory and capture script |

## Project layout

```
sathi/
├─ server/
│  ├─ prisma/schema.prisma      # 30+ models
│  ├─ prisma/seed.ts            # starter data + downloaded media
│  ├─ src/routes/               # auth, posts, messages, jobs, wallet, coins, loaders…
│  └─ src/index.ts              # API, Socket.IO, static /media and web/dist
├─ web/
│  ├─ src/pages/                # 38 screens
│  ├─ src/components/           # UI kit, shell, post card…
│  ├─ src/lib/queries.ts        # all React Query hooks
│  ├─ android/                  # Capacitor Android project + signing
│  └─ assets/                   # icon/splash sources
├─ release/                     # APK, AAB, checksums, store assets
├─ scripts/                     # start/stop, packaging and test-*.ps1 checks
└─ docs/                        # Android, deployment, Play Store, policies
```

---

## Environment variables (server)

| Variable | Purpose |
| --- | --- |
| `PORT` | API port (default `4000`) |
| `DATABASE_URL` | Prisma SQLite URL (`file:./dev.db`) |
| `JWT_SECRET` | Signing secret — change in production |
| `PUBLIC_URL` | Public API origin used in links and notifications |
| `APP_URL` | Web app origin |
| `CORS_ORIGINS` | Comma-separated allowed origins |
| `GOOGLE_CLIENT_ID` | Google OAuth client IDs |
| `GCS_BUCKET` | Optional object storage; empty uses local disk |
| `MEDIA_STORAGE` | `local` (default), `gcs`, or `db` for hosts without a persistent disk |

Web build-time variables:

| Variable | Purpose |
| --- | --- |
| `VITE_API_URL` | Absolute API base, e.g. `https://api.example.com/api` |
| `VITE_NATIVE_API_URL` | API base baked into native builds only |

---

## Verification

- Server and web TypeScript builds pass.
- Money-loader suite passes: config, apply, admin approval, stock, sell, buyer request,
  completion, history, oversell guard, admin revenue and removal of the old gateway
  endpoint. Run `scripts/test-money-loader.ps1` against a running API.
- Wallet suite passes (41 checks): gift idempotency and the 70% creator share, P2P coin
  transfers, block/insufficient guards, atomic withdrawals, rejection refunds, admin
  adjustments, gift catalogue CRUD and the audit trail. Run `scripts/test-wallet.ps1`.
- Agency, monetization and analytics suite passes (72 checks): member approval/rejection,
  manager permissions, removal/leave/disband, task and wallet idempotency, cooldowns,
  cancellation, admin decisions, date ranges, deltas, content and district mix, and
  agency analytics scope. Run `scripts/test-agency.ps1`.
- All **38 routes** load in a headless browser with no console errors, failed requests
  or 5xx responses (admin console included, for the admin account).
- Android debug APK, signed release APK and signed AAB build successfully; both release
  artifacts verify (`apksigner` for the APK, `jarsigner` for the AAB) against
  `CN=Sathi`, SHA-256 `cac548e3…6aa36`.

---

## Security notes for production

- Rotate `JWT_SECRET`, the starter account passwords and the signing keystore password.
- Serve everything over HTTPS; disable cleartext traffic for release builds.
- Approve money loaders manually and review their points and settlements regularly.
- Move SQLite to PostgreSQL for multi-instance deployments (change the Prisma
  provider/datasource and regenerate).
- Put the admin console behind stronger authentication (2FA / SSO).
- Back up the release keystore and `keystore.properties`; losing them prevents updates.
- Review the privacy policy and terms with a lawyer before publishing.

---

## Licence

© Sathi. All rights reserved. The Sathi name, design, code and content are proprietary.
Do not redistribute or deploy without permission.
