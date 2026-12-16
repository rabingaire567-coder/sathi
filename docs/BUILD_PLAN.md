# Sathi build plan — one module at a time

Rule: finish a module, test it for real, report, then wait for the next command.

| # | Module | Status |
| --- | --- | --- |
| 1 | Foundation — server bootstrap, env, database, health, security, errors | ✅ done |
| 2 | Money loaders — remove eSewa, coin stock, sales, approvals, settlements | ✅ done |
| 3 | Auth — register, login, JWT, Google Sign-In, profile | ✅ done |
| 4 | Users & social graph — profiles, follow, friends, search, blocks | ✅ done |
| 5 | Posts, feed & uploads | ✅ done |
| 6 | Stories, reels, likes, comments, shares | ✅ done |
| 7 | Messages & real-time chat | ✅ done |
| 8 | Notifications & community groups | ✅ done |
| 9 | Jobs & freelancers | ✅ done |
| 10 | Marketplace & orders | ✅ done |
| 11 | Wallet, gifts & coins | ✅ done |
| 12 | Agency, monetization & analytics | ✅ done |
| 13 | Admin dashboard | ✅ done |
| 14 | Production hardening & public deploy | ✅ done (free Render + Postgres live, APK 1.1.2) |
| 15 | Frontend — money loader screens and post-signup flow | ✅ done |

## Step 1 — Foundation (done)

- Express bootstrap, typed env, Prisma, health check with DB probe
- CORS, helmet, logging, body limits, global rate limit
- Central errors: 400 invalid JSON, 413 too large, 409 duplicate, 401/403, 500
- Correct 404s; admin routes scoped to `/api/admin`
- Graceful shutdown

## Step 2 — Money loaders (done)

Removed:

- `server/src/esewa.ts`, `server/src/routes/payments.ts`, `scripts/e2e-payments.cjs`
- `Payment` model, `paymentId` on orders, eSewa fields on `User` and `Withdrawal`
- All `ESEWA_*` and `ALLOW_SIMULATED_PAYMENTS` variables from code and deploy configs

Added:

- `LoaderProfile` — business details, wholesale/retail rates, stock, sold, earnings
- `LoaderOrder` — loader buys coin stock from the owner
- `CoinSale` — loader sells coins to a buyer
- `LoaderSettlement` — cash between owner and loader
- `server/src/routes/coins.ts` — buyer and loader endpoints
- Admin loader management in `server/src/routes/admin.ts`
- Bank/wallet withdrawals in `wallet.ts`
- Seeded loader account with starter stock for local testing
- `scripts/test-money-loader.ps1`

Verified live:

| Test | Result |
| --- | --- |
| `/coins/config` | money-loader provider, 4 packages |
| `/coins/loaders` | seeded loader with rate |
| `/loader/apply` | application submitted |
| admin approve loader | rates and code saved |
| admin stock | order created, stock credited |
| `/loader/sell` | buyer coins increased, amount correct |
| buyer request + loader complete | pending sale completed |
| `/coins/history` | purchases and ledger returned |
| oversell | 409 "Not enough coin stock" |
| `/admin/overview` | revenue and coins sold |
| `/payments/config` | 404 (gateway removed) |
| bank withdrawal | works without eSewa |

## Step 15 — Frontend money loader screens (done)

- Removed `PaymentSheet` and all eSewa copy from the web app
- `MoneyLoaderSheet` — buyer picks a loader, requests coins and pays cash
- `/money-loader` — apply, approval status, sell coins, requests, sales, stock and settlements
- Earnings — wallet, bank/wallet withdrawals, coin requests, receipts and loader dashboard link
- Gifts — Recharge opens the cash coin sheet
- Admin — Loaders tab with approve/suspend, stock, orders and settlements; Payouts show bank/wallet
- Verification — free review request; marketplace orders are cash orders; gigs start a chat
- Verified in the browser as buyer, loader and admin with no console errors

## Steps 5–8 — Content & social backend (done)

Feeds and posts:

- `/feed` supports `tab=following`, `type`, `authorId`, `hashtag` and paging
- `/reels` is paginated and accepts `following=true`
- private posts return 403 to anyone except the author
- authors can edit posts; members can save/unsave and read `/posts/saved`

Comments:

- paginated comment list
- delete by the comment author or the post author, with `commentsCount` kept in sync

Notifications:

- `notify()` honours `notificationPrefs` and pushes `notification:new` over Socket.IO
- `GET /notifications/unread-count`
- read, read-all and delete emit `notification:read` so badges update live

Messages:

- history returns the newest page (it used to return the oldest 200) with a `before` cursor
- `message:new`, `message:deleted` and `message:read` are pushed to every member's room
- `GET /conversations/unread-count`
- delete your own message; the conversation preview is recalculated

Schema:

- new `SavedPost` model and `Post.savesCount`
- Postgres schema and `0001_init` regenerated (34 tables)

Verified with `scripts/test-social.ps1` (26 checks), `scripts/test-api.ps1` and `scripts/test-money-loader.ps1`.

## Step 9 — Jobs & freelancers backend (done)

Jobs:

- full job lifecycle: create, edit, close/reopen, delete, view counts
- search and filters by query, location, type, company, sorted by newest or applicants
- apply with a cover letter; duplicate, own-job and closed-job applications are rejected
- applicants are visible only to the poster
- the poster can move an application through `pending → shortlisted → accepted / rejected`
- applicants can withdraw while the application is still pending
- `GET /jobs/mine/applications` and `GET /jobs/mine/posted` for both sides
- notifications on application and on every status change

Freelancers and gigs:

- freelancer directory with search, skill, district, rate filters and sorting
- public profile with published gigs and starting price
- published/draft gigs; drafts are private to the owner
- gig create, edit, delete, view counts and order counts
- gig inquiry creates or reuses a direct chat, sends the first message and notifies the freelancer
- `GET /freelancer/inquiries` and `DELETE /freelancer/inquiries/:id`

Schema:

- new `GigInquiry` model
- `Job` gained `viewsCount`, `closedAt`, `updatedAt`
- `JobApplication` gained `reviewedAt`, `updatedAt` and status indexes
- `Gig` gained `viewsCount`, `ordersCount`, `updatedAt`
- Postgres schema and `0001_init` regenerated (34 tables)

Frontend:

- posted jobs show an applicant status selector plus close/reopen
- job detail shows the live application status and a withdraw action
- freelancer profile “Order” / “Hire now” now creates a real inquiry and opens the chat
- freelancer studio lists client inquiries with open-chat and dismiss actions

Verified with `scripts/test-jobs.ps1` (40 checks), the browser smoke test and all earlier test scripts.

## Step 10 — Marketplace & orders (done)

Listings:

- coin-priced listings; `price` stays as an NPR reference at 1 coin ≈ NPR 1.20
- search, category, condition, location and min/max coin filters; newest and price sorting
- paging with `total` and `hasMore`
- create, edit, archive and delete; listings with order history can only be archived
- stock tracking, view counts, sold counts and `mine` flags
- drafts stay private through the `active / sold / archived` status
- detail returns the seller summary and similar items

Orders (coin escrow):

- buyer coins are debited at order time and held by the platform
- `pending → confirmed → shipped → delivered`; seller confirms/ships, buyer receives
- buyer or seller can cancel while pending/confirmed; coins are refunded and stock restored
- either side can dispute a shipped order; escrow freezes for admin review
- admin resolution can release to the seller or refund the buyer
- idempotency key + unique `(buyerId, idempotencyKey)` and a rate limit prevent double charges
- atomic conditional debit and stock checks block overspending and overselling
- notifications on every step through `notify()`
- `GET /orders/:id` with buyer/seller/admin permissions

Safety:

- report a listing with a reason and details; duplicates are merged
- `GET /admin/product-reports` and `PATCH /admin/product-reports/:id`
- `GET /admin/disputes` and `POST /orders/:id/resolve`

Schema:

- `Product`: `priceCoins`, `stock`, `viewsCount`, `soldCount`, `soldAt`, `updatedAt`
- `Order`: `sellerId`, coin amounts, quantity, snapshots, status timestamps, `idempotencyKey`
- `CoinTransaction` gained `refId` for marketplace ledger rows
- new `ProductReport` model (35 tables)

Frontend:

- marketplace cards and detail show coin prices with the NPR reference
- buy-with-coins modal with quantity and delivery details
- new order detail page with the escrow timeline and confirm/ship/receive/cancel/dispute actions
- seller listing manager for price, stock and status
- listing report modal; admin moderation tab for reports and disputes

Verified with `scripts/test-marketplace.ps1` (52 checks), the browser smoke test and the earlier test scripts.

## Step 11 — Wallet, gifts & coins (done)

- every gift send and coin transfer accepts an `idempotencyKey`; a retry returns the first result instead of charging again
- gifts debit with a conditional `updateMany` inside a transaction, store the optional message, and pay the creator 70% to their NPR balance
- new member-to-member coin transfer: `POST /api/coins/transfer` and `GET /api/coins/transfers`, blocked for self and blocked members, written to both coin ledgers and notified
- withdrawals reserve the balance atomically, carry a unique `WD-…` reference and an idempotency key, and show as reserved on the wallet
- admin payout review records the reviewer, timestamp and rejection note and refunds rejected requests automatically
- admin ledger tab: member search, coin and NPR balance adjustments with a reason, gift catalogue CRUD, and a full audit trail
- `AdminAudit` records every money-moving admin action (withdrawals, adjustments, loader stock/settlements, disputes, gift changes)

Verified with `scripts/test-wallet.ps1` (41 checks), the browser smoke test (Earnings transfers and the admin Ledger tab) and the earlier test scripts.

## Step 12 — Agency, monetization & analytics (done)

- agency member lifecycle: approve, reject, promote/demote managers, remove, leave and disband, with a 50-member cap and owner/manager permissions
- weekly tasks stay unique per `[user, task, week]`; claims are atomic, so two taps cannot award points twice
- agency wallet claims reserve pooled points atomically, pay the owner's NPR balance, and are idempotent through a unique `[agencyId, idempotencyKey]`; owners can list past claims
- creator applications gain a 7-day reapply cooldown after rejection, a cancel path while pending, tier/benefit payloads and admin decision notes with reviewer + timestamp
- analytics rewritten around real post, follow and gift rows: 7/30/60/90-day and custom ranges, previous-period deltas, follower growth by day, content mix, district mix and agency-wide scope for owners/managers
- admin creator review now asks for a rejection reason and an approval tier, shows the decision note/reviewer, and writes an `AdminAudit` row

Verified with `scripts/test-agency.ps1` (72 checks), the wallet, marketplace, social, jobs, money-loader and API suites, server/web builds and the browser smoke test.

## Step 14 - Public deployment (in progress)

Goal: a Sathi instance reachable from any device without the development PC, and without a credit card.

Done:

- MEDIA_STORAGE=db keeps uploads in a new MediaObject table so they survive restarts on hosts with an ephemeral disk (free Render, Railway, Fly); /media/:name reads the database first and falls back to local files. Large videos are stored as 4 MB MediaChunk rows and streamed with HTTP range support, so a 10 minute upload never has to fit in one request or in the server's memory (512 MB per-file cap in this mode).
- PUBLIC_URL, APP_URL and CORS fall back to Render's RENDER_EXTERNAL_URL, so a hosted instance needs no URL editing
- `npm run build:prod` generates the Postgres Prisma client and builds the API and web app; `npm run start:prod` seeds only an empty database (SEED_ONLY_IF_EMPTY=1) and then starts the API. Schema changes are pushed before a deploy with `npm run db:push:postgres`, never during startup, so an old release can never stall on a Prisma data-loss prompt
- `render.yaml` blueprint: one free web service serving API + web + media + Socket.IO, with Neon Postgres passed in as DATABASE_URL; MEDIA_STORAGE=db and a generated JWT_SECRET are preset
- docs/RENDER_FREE_DEPLOY.md: Neon setup, Render blueprint steps, Google OAuth origin for the new URL, a free keep-awake cron, and the 1.1.2 APK build with VITE_NATIVE_API_URL pointed at the public host

Verified: database media upload/download is byte-identical through /api/uploads + /media/*, the seed guard skips a populated database, the server builds, and the social (26) and API suites still pass.

Remaining: actual deploy needs the owner's Render and Neon sign-ins (both free, no card), then register the Render origin in Google Cloud and rebuild APK 1.1.2. The VPS path in docs/VPS_DEPLOY.md stays as the upgrade route.

