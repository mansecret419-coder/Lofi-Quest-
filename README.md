# LOFI QUEST

A 2D side-scrolling survival-puzzle adventure built with **React + TypeScript + Phaser** and an Express backend with truthful **Sui (`@mysten/dapp-kit-react`, `@mysten/sui`)**, **zkLogin**, **Kiosk**, **Sponsored Gas**, and **Walrus** integration hooks.

## Local Development

```bash
npm install
npm run dev
```

The Express + Vite server listens on `http://localhost:3000`.

### Production Build

```bash
npm run build
npm start
```

---

## Gameplay & Controls

- **Move Left / Right**: `A` / `D`, `ArrowLeft` / `ArrowRight`, or bottom-left touch arrows
- **Jump**: `W`, `ArrowUp`, `Space`, or bottom-right Jump button
- **Interact / Action (Push / Rune Lever / Unlock Cage)**: `E`, `F`, or bottom-right Action (`USE`) button
- **Pause**: `P`, `Esc`, or top-right Pause (`||`) button

### Playable Vertical Slice

1. **Story Mode (`Frostpeak Valley — Stage 1: Find the Ancient Crystal`)**:
   - Traverse icy ledges, collect Coins & Sui Shards, stomp or dodge Frost Slimes, push the wooden crate onto the blue Rune Pad (or press `E` / `USE` near it) to unlock the Castle Ice Barrier, and claim the glowing Ancient Crystal (`1/1`).
2. **Rescue Mode (`Moonlit Ruins — Stage 1: Rescue 3 Villagers`)**:
   - Cross the swaying wooden suspension bridge under the full moon, avoid shadow slimes & frost spikes, rescue all 3 stranded villagers (`1/3 -> 2/3 -> 3/3`) by pressing `E` / `USE` near their cages, and enter the Moonlit Escape Portal.

---

## Verification & Manual Test Checklist

- [ ] **Loading Screen**: Loads generated alpine backdrops cleanly, shows progress `0%–100%`, rotates tips, and transitions to Login.
- [ ] **Login / Guest & Account Upgrade**: `Play as Guest` enters Main Lobby immediately; `Connect Sui Wallet` opens `@mysten/dapp-kit-react` wallet selector; `Continue with Google` / `Apple` clearly reports missing OAuth/zkLogin env vars when unconfigured rather than faking login.
- [ ] **Lobby**: Top HUD displays `LofiExplorer`, editable player name, `Lv. X`, XP bar, separate **SUI** (onchain) and **COINS** (offchain) balances, Daily Rewards claim, Events, Inventory, Leaderboard, Character Customizer, and `START ADVENTURE >>`.
- [ ] **Mode Select & Island Roadmap**: Launches Story Mode (`frostpeak-1`) and Rescue Mode (`moonruins-1`); remaining stages in the 3 × 4 roadmap clearly show as `LOCKED / UPCOMING`.
- [ ] **Story & Rescue Gameplay**: Physics, jumping, coins, 3-heart damage & knockback, pause/resume, victory & game-over screens, and `/api/leaderboard` score submission work cleanly.
- [ ] **Backend API Security & Config Status**: `/api/health`, `/api/config-status`, `/api/leaderboard`, and `/api/sponsor` respond truthfully (with `/api/sponsor` returning HTTP `503` when `SUI_SPONSOR_PRIVATE_KEY` is not configured).

---

## Sui Environment & Deployment Checklist

All Sui variables are documented in `.env.example`. Never commit private keys or OAuth client secrets.

### Client Public Variables (`VITE_*`)
| Variable | Purpose |
| --- | --- |
| `VITE_SUI_NETWORK` | `testnet` (default), `mainnet`, or `devnet` |
| `VITE_GOOGLE_CLIENT_ID` | Google OpenID Client ID for zkLogin |
| `VITE_APPLE_CLIENT_ID` | Apple Services ID for zkLogin |
| `VITE_ZKLOGIN_PROVER_URL` | Mysten/self-hosted zkLogin prover URL |
| `VITE_ZKLOGIN_SALT_URL` | User salt service URL |
| `VITE_ENOKI_API_KEY` | Optional Mysten Enoki public API key |
| `VITE_LOFI_PACKAGE_ID` | Deployed Move package ID for LOFI QUEST assets |
| `VITE_KIOSK_ID` | Sui Kiosk object ID for marketplace listings |
| `VITE_TRANSFER_POLICY_ID` | Sui TransferPolicy object ID |
| `VITE_SPONSOR_ENDPOINT` | Backend sponsor endpoint (defaults to `/api/sponsor`) |
| `VITE_WALRUS_PUBLISHER_URL` | Optional Walrus publisher URL for save backups |
| `VITE_WALRUS_AGGREGATOR_URL` | Optional Walrus aggregator URL |

### Server-Only Variables (`server.ts`)
| Variable | Purpose |
| --- | --- |
| `SUI_NETWORK` | Target network (`testnet` / `mainnet`) |
| `SUI_SPONSOR_PRIVATE_KEY` | Ed25519 sponsor gas wallet secret key (never exposed to browser) |
| `SPONSOR_ALLOWED_PACKAGE_ID` | Allowlisted Move package prefix enforced by `/api/sponsor` |
| `SPONSOR_MAX_GAS_BUDGET` | Maximum MIST gas budget per sponsored call |
| `ALLOWED_ORIGIN` | Optional explicit CORS origin for production |
