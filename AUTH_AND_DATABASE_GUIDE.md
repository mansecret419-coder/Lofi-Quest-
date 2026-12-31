# LOFI QUEST — Authentication, Sui zkLogin, Player Database & Deployment Guide

This document explains how authentication, Sui zkLogin wallets, Firestore player storage, cloud saves, security rules, the Admin Console, and Vercel hosting work together in **LOFI QUEST**.

---

## 1. Architecture Overview (Separate, Interoperable Systems)

LOFI QUEST intentionally separates **player authentication** from **Sui wallet ownership**:

1. **Google Authentication (Firebase Auth)**
   - Powers **Continue with Google** on `LoginScreen` and `AccountLinkModal`.
   - Creates or restores a permanent, globally unique **Player ID** (`LQ-XXXXXXXX`) mapped 1:1 to the Firebase Auth `uid`.
   - Enables automatic cross-device cloud saves, activity logs, match history, and transaction tracking in Firestore.
   - Does **not** automatically create a Sui wallet.

2. **Sui Wallet via Google zkLogin (`/api/zklogin/*`)**
   - Powers **Connect / Create Sui Wallet** on `LoginScreen` and `AccountLinkModal`.
   - Uses Google OAuth + server-side JWT signature verification (`RS256` against Google JWKS) + deterministic 128-bit salt to derive a Sui address.
   - When the player is also signed in with Google (Firebase Auth), the verified `zkLoginAddress` is safely linked to their `/players/{uid}` record without changing their Player ID.
   - Optional installed browser wallets (Slush / Suiet / etc.) remain available inside `AccountLinkModal`.

3. **Guest Mode**
   - Powers **Continue as Guest** on `LoginScreen`.
   - Assigns a local `guestId` (`GUEST-XXXXXXXX`) stored in `localStorage`.
   - Saves coins, XP, relics, settings, and unlocked levels on the current browser/device only.
   - Signing in with Google later performs a **non-destructive merge** (`mergeGuestAndCloudProfile`) so guest progress is never lost.

Apple Sign-In has been removed from all player-facing UI (`LoginScreen`, `AccountLinkModal`, `SuiDiagnosticsModal`, and client `zklogin.ts`).

---

## 2. Firestore Player Database Schema (16 Collections)

All 9 existing game configuration collections (`gameConfig`, `cosmetics`, `kioskItems`, `levels`, `events`, `communityLinks`, `leaderboard`, `hiddenScores`, `admins`) are preserved untouched.

### New Player Ecosystem Collections

| Collection | Document Key | Access | Purpose |
| --- | --- | --- | --- |
| `/players/{uid}` | Firebase `uid` | Owner read/update safe fields; Admin read/list/suspend | Private account record (`playerId`, `email`, `username`, `status`, `suiWalletAddress`, `zkLoginAddress`, timestamps). No passwords or private keys. |
| `/playerIds/{playerId}` | `LQ-XXXXXXXX` | Owner/Admin read; immutable create | Global uniqueness lock ensuring 1:1 mapping between `uid` and permanent `playerId`. |
| `/playerPublic/{uid}` | Firebase `uid` | Public read; owner write | Non-PII explorer card (`playerId`, `username`, `level`, `equippedCosmeticId`, `bestScore`, `wins`). |
| `/playerProgress/{uid}` | Firebase `uid` | Owner/Admin read; monotonic `syncVersion` update | Cloud save (`level`, `xp`, `coins`, `suiShardsCollected`, `totalPlaytimeSec`, cosmetics, levels, inventory, achievements, daily cache, settings, stats). |
| `/playerActivity/{activityId}` | Auto ID | Owner/Admin read; append-only create | Audit log (`login`, `logout`, `guest_upgrade`, `game_started`, `game_completed`, `game_failed`, `item_unlocked`, `reward_claimed`, `wallet_connected`, `admin_status_change`). |
| `/matchHistory/{matchId}` | Auto ID | Owner/Admin read; append-only create | Run history (`mode`, `levelId`, `won`, `score`, `durationSec`, `coinsEarned`, `xpEarned`, `heartsRemaining`). |
| `/playerTransactions/{txId}` | Auto ID | Owner/Admin read; append-only create | Local/wallet transaction log (`cosmetic_unlock`, `kiosk_purchase`, `daily_reward`, `wallet_link`, `zklogin_verify`). |

---

## 3. Cloud Save & Conflict Prevention

- **Debounced Sync:** Progress automatically syncs ~1.6 seconds after level completions, cosmetic unlocks, daily reward claims, username updates, or settings changes.
- **Optimistic Locking (`syncVersion`):** `firestore.rules` enforces `incoming().syncVersion == existing().syncVersion + 1` and `totalPlaytimeSec >= existing().totalPlaytimeSec`. If another device saved a newer version, the client merges both non-destructively before incrementing `syncVersion`.
- **Offline Queue:** Failed/offline writes set a pending flag in `localStorage` and automatically retry when the browser fires the `online` event (or via **Sync Now** in Settings).
- **No-loss Guest Upgrade:** Upgrading a Guest session preserves the higher level/XP pair, highest coin balance, highest shard count, union of unlocked skins/levels/achievements, and highest item quantities.

---

## 4. Security Rules & Admin Management

### Key Safeguards in `/firestore.rules`
- Default deny on every unlisted path (`/{document=**}`).
- Verified email required (`request.auth.token.email_verified == true`) for player account and admin writes.
- Strict PII separation: emails and wallet addresses live only in `/players/{uid}` (never in `/playerPublic/{uid}`).
- Atomic first-login batch validation using `existsAfter()` and `getAfter()` so `/players/{uid}`, `/playerIds/{playerId}`, `/playerPublic/{uid}`, and `/playerProgress/{uid}` must all agree on the exact `playerId`.
- Append-only immutability on `/playerActivity`, `/matchHistory`, and `/playerTransactions` (`update`/`delete` denied).
- Admin-only `status` moderation (`active` ↔ `suspended`); suspended accounts are blocked from writing progress, matches, or transactions.

### Important Note on Deploying Rules
The updated `firestore.rules` passed `@firebase/eslint-plugin-security-rules` locally with zero errors. However, automated deployment from this workspace returned a caller permission error from the Firebase deploy endpoint. To publish the updated rules to Firebase (`arboreal-argon-sk4jk`, database `ai-studio-lofiquest-ed77e5dd-ecde-4a9e-8d75-76e8fb9fdee1`):
1. Open the **Firebase Console → Firestore Database → Select database `ai-studio-lofiquest-ed77e5dd-ecde-4a9e-8d75-76e8fb9fdee1` → Rules**.
2. Paste the contents of `/firestore.rules` and click **Publish**.
3. Or run from an authenticated CLI: `firebase deploy --only firestore:rules`.

> Always review and test your `firestore.rules` in the Firebase Rules Simulator before opening the game to a broad public audience.

### Adding `mansecret419@gmail.com` (or Other Admins)
The existing bootstrap owner (`sammyayodele19@gmail.com`) is preserved so no one is locked out. To grant admin access to additional verified Google emails (such as `mansecret419@gmail.com`):
1. Sign into the Admin Console (`?admin=1` or `#admin`) with the bootstrap owner account.
2. Open the **Admins** tab.
3. Add `mansecret419@gmail.com` and save.
4. Once added, that account can access all tabs including **Players** (search by `LQ-XXXXXXXX` or username, inspect profile/activity/matches/transactions, and suspend/restore accounts).

---

## 5. External Setup Checklist

### A. Firebase Console (`arboreal-argon-sk4jk`)
1. **Authentication → Sign-in method:** Ensure **Google** provider is enabled.
2. **Authentication → Settings → Authorized domains:** Add every bare hostname (no `https://`, no trailing slash):
   - **`lofi-quest-frlp.vercel.app`** (exact production Vercel domain)
   - `ais-dev-vbklseqivtuj7zy2clfogr-135924299238.europe-west2.run.app`
   - `ais-pre-vbklseqivtuj7zy2clfogr-135924299238.europe-west2.run.app`
   - `localhost`
   - (Keep `arboreal-argon-sk4jk.firebaseapp.com` and `arboreal-argon-sk4jk.web.app`.)
   - Note: Each Vercel preview deployment URL (`lofi-quest-frlp-*.vercel.app`) is a separate hostname and must be added if you test Google Sign-In on previews.
3. **Firestore Database:** Publish `/firestore.rules` to database `ai-studio-lofiquest-ed77e5dd-ecde-4a9e-8d75-76e8fb9fdee1`.

### B. Google Cloud OAuth (`800412775361-67028ucmr4mueunrskbfgm2n09pf8ee8.apps.googleusercontent.com`)
In Google Cloud Console → **APIs & Services → Credentials**, open the Web OAuth 2.0 Client ID and add:
- **Authorized JavaScript origins:**
  - `https://lofi-quest-frlp.vercel.app`
  - `https://arboreal-argon-sk4jk.firebaseapp.com`
  - `https://ais-dev-vbklseqivtuj7zy2clfogr-135924299238.europe-west2.run.app`
  - `https://ais-pre-vbklseqivtuj7zy2clfogr-135924299238.europe-west2.run.app`
- **Authorized redirect URIs:**
  - `https://arboreal-argon-sk4jk.firebaseapp.com/__/auth/handler` (default Firebase Auth handler)
  - `https://lofi-quest-frlp.vercel.app/__/auth/handler` (optional same-origin Vercel proxy for iPhone Safari redirect auth)
  - `https://lofi-quest-frlp.vercel.app/auth/zklogin/callback` (separate Sui zkLogin backend flow, when `/api/zklogin/*` is hosted/proxied)

### C. iPhone Safari Popup vs. Redirect Strategy
- By default (`authDomain: arboreal-argon-sk4jk.firebaseapp.com`), Google sign-in uses **`signInWithPopup`** inside the click gesture so regular iPhone Safari tabs avoid Intelligent Tracking Prevention (ITP) losing cross-domain redirect state.
- `getRedirectResult(auth)` is also wired on app startup, and a **Try Redirect Sign-In** link appears if a browser blocks the popup.
- To make **`signInWithRedirect` first-party and fully reliable on iPhone Safari (including Home Screen Web Apps)**, `/vercel.json` now proxies `/__/auth/:path*` to `arboreal-argon-sk4jk.firebaseapp.com`. After adding `https://lofi-quest-frlp.vercel.app/__/auth/handler` to Google Cloud OAuth and `lofi-quest-frlp.vercel.app` to Firebase Authorized domains, set `VITE_FIREBASE_AUTH_DOMAIN=lofi-quest-frlp.vercel.app` in Vercel and redeploy.

### D. Sui zkLogin Persistent Address Recovery
For a player to recover the **exact same Sui address** every time they verify with Google zkLogin:
- Configure **either** `ENOKI_API_KEY` (Mysten Enoki) **or** a permanent random `ZKLOGIN_MASTER_SALT_SECRET` (at least 32 chars) **or** a dedicated `ZKLOGIN_SALT_URL`.
- **Never rotate or lose `ZKLOGIN_MASTER_SALT_SECRET` after real users sign in**, because changing the salt derives a different Sui address for the same Google account.

### E. Vercel Deployment & Critical Backend Caveat
1. This repository now includes `/vercel.json` for SPA route fallback, `/__/auth/*` proxy, asset caching, and security headers, plus chunk splitting in `/vite.config.ts` (`vendor-phaser`, `vendor-firebase`, `vendor-sui`, `vendor-react`) so mobile Safari loads quickly without stalling.
2. **Important:** Vercel's default Vite deployment serves **static frontend files only** — it does **not** automatically run the long-lived Express server in `server.ts`.
   - **Firebase Google Auth, Cloud Saves, Guest Mode, Story Mode, Rescue Mode, and the Admin Console** all work directly on static Vercel hosting.
   - **`/api/zklogin/*`, `/api/config-status`, `/api/leaderboard`, and `/api/sponsor`** require running `server.ts` on a Node.js host (or porting those routes to serverless functions / proxying `/api/*` in `vercel.json` to your backend URL).

### E. Environment Variables Reference (No Secrets in Git)
See `/.env.example` for the complete list:
- **Optional client overrides (defaults come from `firebase-applet-config.json`):** `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_DATABASE_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`.
- **Server zkLogin & Sui:** `GOOGLE_CLIENT_ID`, `ZKLOGIN_MASTER_SALT_SECRET`, `ENOKI_API_KEY`, `ZKLOGIN_PROVER_URL`, `ZKLOGIN_SALT_URL`, `SESSION_SECRET`, `APP_URL`, `ALLOWED_ORIGIN`, `SUI_NETWORK`.

---

## 6. Troubleshooting Black Screens & Sign-In Errors

- **Blank / Black Screen on Vercel or Mobile Safari:**
  - Confirm `vercel.json` is deployed so non-file routes rewrite to `/index.html`.
  - `#lofi-boot-splash` in `index.html` now shows an inline diagnostic error screen after 12 seconds or on fatal JS errors instead of staying black.
  - `AppErrorBoundary` now wraps `<App />` in `src/main.tsx`.
  - Both `GameScreen.tsx` and `ChristmasEventScreen.tsx` catch Phaser initialization failures and show a Retry / Back UI.
  - Firebase Auth degrades gracefully through `indexedDBLocalPersistence` → `browserLocalPersistence` → `inMemoryPersistence` for Safari private browsing.
- **`auth/unauthorized-domain` on Google Sign-In:**
  - Add the exact hostname (without `https://`) in Firebase Console → Authentication → Settings → Authorized domains.
- **`zkLogin` returns 404 or "Setup Needed":**
  - Check that `server.ts` is actually running and handling `/api/zklogin/*`, and that `GOOGLE_CLIENT_ID` + `ZKLOGIN_MASTER_SALT_SECRET` (or `ENOKI_API_KEY`) are set on the server.
- **Pop-up Blocked on Mobile:**
  - Allow popups for the game domain and tap the button directly.
