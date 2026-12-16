# Google Play Store package

Everything needed to publish **Sathi** is prepared except the Play Console account and
the final production API URL. This document contains the listing copy, graphic specs,
policy answers and the upload checklist.

> **Read this first — payments policy.** Google Play requires **Google Play Billing**
> for in-app purchases of digital goods (coins, paid verification, digital
> subscriptions). Coins are sold for cash by independent money loaders, which is a
> cash-in-person model, but selling in-app currency inside a Play-distributed app can
> still fall under the Payments policy. Before publishing:
> - use **Google Play Billing** for coins in the Play build, **or**
> - publish a Play build with coin purchases disabled and keep money-loader top-ups on
>   the web/app used outside Play, **or**
> - distribute the money-loader build directly as an APK outside Play.
>
> The current AAB is suitable for internal testing and direct APK distribution.
> Do not submit it to Google Play production without resolving the billing policy.

---

## 1. App identity

| Field | Value |
| --- | --- |
| App name | `Sathi: Create & Earn` |
| Package | `np.com.sathi.app` |
| Default language | English (en-US) |
| App category | Social |
| Tags | Social networking, Creators, Marketplace, Jobs |
| Contact email | `support@sathi.app` |
| Privacy policy URL | host `docs/PRIVACY_POLICY.md` as a public page, e.g. `https://sathi.app/privacy` |
| Website | `https://sathi.app` (replace with the real domain) |
| Ads | No |
| In-app purchases | Yes (coins, verification) — see the payments note above |

## 2. Store listing copy

### Short description (max 80 characters)

```
Nepal's creator super app — share, chat, hire, sell and earn with coins.
```

### Full description (max 4000 characters)

```
Sathi is Nepal's creator and community super app — one place to share your life, grow an audience, find work, hire talent, sell things and get paid.

BUILT FOR CREATORS
Post photos, videos, polls and articles. Watch reels, follow the people you love and grow a real audience. See views, engagement, audience districts and your best posts in a clean creator dashboard.

CONNECT WITH YOUR PEOPLE
Add friends, send direct messages, create group chats and build communities in groups. Get notified about the things that matter and control exactly who can reach you.

WORK & HIRE
Browse jobs across Nepal, apply in a tap and track your applications. Offer your skills as a freelancer, publish gigs and receive paid orders. Post a job and review applicants from your phone.

BUY & SELL
List items in the marketplace, chat with buyers and arrange the sale securely. Physical orders and freelance services are settled directly between buyer and seller.

EARN & WITHDRAW
Send gifts with coins, support the creators you love and receive gifts on your own posts. Track your wallet, save your payout account and request withdrawals. Payouts are reviewed by a real person to keep the platform safe.

GROW WITH AN AGENCY
Join a creator team, complete weekly tasks and pool points into a shared agency wallet. Agencies make it easier for new creators to earn together.

VERIFY & MONETISE
Apply for profile verification to unlock creator tools and a blue check. Meet the tier requirements, apply for monetization and unlock gifts, tips, memberships and brand deals.

GET COINS FROM A LOADER
Coins are topped up in person with an approved Sathi money loader. Pay cash, get coins instantly, and keep a receipt in your wallet. Sathi never asks for a bank password, wallet PIN or OTP.

PRIVACY FIRST
Choose a private account, control who can follow, message and comment, and turn your activity status on or off. Your email and phone number are never public.

Sathi is made with care in Kathmandu for Nepali creators, freelancers, sellers and communities.

Terms and privacy: see the links on this page.
```

### What's new (max 500 characters)

```
First release of Sathi 1.0.
• Feed, reels, stories and explore
• Friends, messages and groups
• Jobs, freelancers and marketplace
• Creator analytics, gifts, coins and wallet
• Cash top-ups from approved money loaders
• Profile verification and monetization
```

## 3. Graphics

| Asset | Requirement | Status |
| --- | --- | --- |
| App icon | 512 × 512 PNG, 32-bit, no transparency | `release/store-assets/icon-512.png` |
| Feature graphic | 1024 × 500 PNG/JPEG | `release/store-assets/feature-graphic.png` |
| Phone screenshots | 2–8, 16:9 or 9:16, min 320 px, max 3840 px | `release/store-assets/phone-*.png` (1080 × 1920) |
| 7-inch tablet | optional | — |
| 10-inch tablet | optional | — |
| Promo video | optional YouTube URL | — |

Screenshot captions and the exact upload order are in
`release/store-assets/README.md`. Suggested set:

1. Home feed — “Your people, your feed.”
2. Creator analytics — “Know what works.”
3. Gifts / coins — “Support creators you love.”
4. Wallet — “Top up with a money loader.”
5. Marketplace — “Buy and sell in your community.”
6. Agency — “Grow together.”
7. Verification — “Stand out. Get verified.”
8. Messages — “Real conversations.”

The captured set already follows this order (login, home, analytics, gifts, earnings,
marketplace, agency, explore). Keep text overlays short and do not show real personal
data. Use dedicated test accounts for the screenshots.

## 4. Content rating questionnaire

Answer honestly; the expected outcome is **Teen / 13+**:

- Category: Social networking / communication.
- User-generated content: **Yes** — users can post text, photos and videos.
- Users can interact: **Yes** — messaging, comments, follows, groups.
- Moderation: **Yes** — block, report, admin review and community guidelines.
- Violence, sexual content, profanity, drugs, gambling: **No** in the default
  experience (user content is moderated).
- Location sharing: **No** precise location is shared.
- Digital purchases: **Yes** (coins/verification).
- Ads: **No**.

Also complete the **Target audience** section (13+ recommended) and the **Data safety**
form.

## 5. Data safety (suggested answers)

| Data type | Collected | Shared | Purpose | Optional |
| --- | --- | --- | --- | --- |
| Name | Yes | No | Account, profile | No |
| Email address | Yes | No | Account, login, receipts | No |
| Phone number | Yes (loader contact) | With money loader | Payouts, coin top-ups | Yes |
| Photos and videos | Yes | No | User content | Yes |
| Messages | Yes | No | Chat | Yes |
| App activity (likes, views) | Yes | No | Feed, analytics | No |
| Purchase history | Yes | With money loader | Coins, receipts | No |
| Device or other IDs | Yes | No | Security, diagnostics | No |

If **Google Sign-In** is enabled, name, email address and profile photo may also come
from the user's Google account (used only for login and profile). No Google password is
ever received.

- Data is encrypted in transit in production (HTTPS).
- Users can deactivate or delete their account from Settings → Account status (30-day
  deletion grace period, cancellable by logging in) or email `privacy@sathi.app`.
- Data is not sold.
- Data handling follows the published privacy policy.

## 6. App access for reviewers

Create dedicated reviewer accounts and enter their credentials only in **Play Console →
App access** (never commit credentials to this repository):

- One regular member account so reviewers can browse the feed, stories, chat, live,
  marketplace and freelancer flows.
- One reviewer admin account with the `admin` role if admin screens need review.

Do not require SMS/OTP for reviewer accounts. Rotate or disable both accounts after the
review is complete.

## 7. Upload checklist

1. Create the app in Play Console with package `np.com.sathi.app`.
2. Fill in **App content**: privacy policy, ads, content rating, target audience,
   data safety, government apps, financial features (if asked).
3. Set up **Store listing**: name, short/full description, icon, feature graphic,
   screenshots, contact details.
4. Create an **Internal testing** release and upload the latest signed `.aab` in
   `release/` (version 1.3.1 once built).
5. Add internal testers and install from the Play link to verify on a real device.
6. Fix the **digital goods billing** issue described at the top.
7. Point the app at the production HTTPS API and rebuild the AAB with an incremented
   `versionCode`.
8. Promote to **Closed testing → Production**, complete the review questionnaire and
   submit.

## 8. Release notes template

```
Sathi 1.3.1
• A complete social and creator-economy app for Nepal
• Feed, reels, stories and explore
• Messenger-style chat with photos and voice notes
• Friends, real-time messages and groups
• Live streaming for Rising Creator members
• Jobs, freelancers with coin escrow and marketplace (physical + digital)
• Creator analytics, gifts, coins and wallet
• Cash coin top-ups from approved money loaders and payout requests
• Paid verification (monthly or annual) with admin review
• Monetization, agencies, account deactivation and deletion
• Sign in with Google on web and Android
```

## 9. After approval

- Monitor crashes in **Android vitals**.
- Respond to policy emails within the stated deadline.
- Keep the keystore and `keystore.properties` backed up.
- Rotate or disable reviewer/admin passwords after the review is complete.
- Keep the privacy policy and terms of service reviewed by a lawyer.
