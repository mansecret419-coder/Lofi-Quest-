import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

interface StoredLeaderboardEntry {
  id: string;
  playerName: string;
  mode: 'story' | 'rescue';
  levelId: string;
  score: number;
  durationSec: number;
  coins: number;
  authType: 'guest' | 'google' | 'apple' | 'wallet';
  verification: 'Offchain Submitted' | 'Offchain Verified';
  createdAt: string;
}

const VALID_LEVEL_IDS = new Set([
  'frostpeak-1',
  'frostpeak-2',
  'frostpeak-3',
  'frostpeak-4',
  'frostpeak-5',
  'tundra-1',
  'tundra-2',
  'tundra-3',
  'tundra-4',
  'tundra-5',
  'frostfall-1',
  'frostfall-2',
  'frostfall-3',
  'frostfall-4',
  'frostfall-5',
  'moonruins-1',
]);

const LEADERBOARD_FILE = process.env.LEADERBOARD_FILE?.trim() || '/tmp/lofi-quest-leaderboard.json';
let leaderboardEntries: StoredLeaderboardEntry[] = [];

try {
  if (fs.existsSync(LEADERBOARD_FILE)) {
    const raw = fs.readFileSync(LEADERBOARD_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      leaderboardEntries = parsed.slice(0, 100);
    }
  }
} catch {
  leaderboardEntries = [];
}

function saveLeaderboard() {
  const tmpFile = `${LEADERBOARD_FILE}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.mkdirSync(path.dirname(LEADERBOARD_FILE), { recursive: true });
    fs.writeFileSync(tmpFile, JSON.stringify(leaderboardEntries, null, 2), 'utf8');
    fs.renameSync(tmpFile, LEADERBOARD_FILE);
  } catch {
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {
      // ignore cleanup error
    }
  }
}

// Simple per-IP sliding-window rate limiter with stale bucket pruning
const rateBuckets = new Map<string, number[]>();
function isRateLimited(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  if (rateBuckets.size > 500) {
    for (const [k, list] of rateBuckets) {
      const fresh = list.filter((t) => now - t < windowMs);
      if (fresh.length === 0) {
        rateBuckets.delete(k);
      } else {
        rateBuckets.set(k, fresh);
      }
    }
  }
  const timestamps = (rateBuckets.get(key) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxRequests) {
    rateBuckets.set(key, timestamps);
    return true;
  }
  timestamps.push(now);
  rateBuckets.set(key, timestamps);
  return false;
}

function getConfigStatus() {
  const networkRaw = (process.env.SUI_NETWORK || process.env.VITE_SUI_NETWORK || 'testnet').toLowerCase();
  const network = networkRaw === 'mainnet' || networkRaw === 'devnet' ? networkRaw : 'testnet';

  const googleConfigured = Boolean(process.env.VITE_GOOGLE_CLIENT_ID?.trim());
  const appleConfigured = Boolean(process.env.VITE_APPLE_CLIENT_ID?.trim());
  const proverConfigured = Boolean(process.env.VITE_ZKLOGIN_PROVER_URL?.trim());
  const saltConfigured = Boolean(process.env.VITE_ZKLOGIN_SALT_URL?.trim());
  const enokiConfigured = Boolean(process.env.VITE_ENOKI_API_KEY?.trim());

  const zkMissing: string[] = [];
  if (!googleConfigured && !appleConfigured) {
    zkMissing.push('VITE_GOOGLE_CLIENT_ID or VITE_APPLE_CLIENT_ID');
  }
  if (!enokiConfigured && !proverConfigured) {
    zkMissing.push('VITE_ZKLOGIN_PROVER_URL (or VITE_ENOKI_API_KEY)');
  }
  if (!saltConfigured) {
    zkMissing.push('VITE_ZKLOGIN_SALT_URL');
  }

  const packageConfigured = Boolean(process.env.VITE_LOFI_PACKAGE_ID?.trim());
  const kioskConfigured = Boolean(process.env.VITE_KIOSK_ID?.trim());
  const transferPolicyConfigured = Boolean(process.env.VITE_TRANSFER_POLICY_ID?.trim());
  const kioskMissing: string[] = [];
  if (!packageConfigured) kioskMissing.push('VITE_LOFI_PACKAGE_ID');
  if (!kioskConfigured) kioskMissing.push('VITE_KIOSK_ID');
  if (!transferPolicyConfigured) kioskMissing.push('VITE_TRANSFER_POLICY_ID');

  const sponsorKeyConfigured = Boolean(process.env.SUI_SPONSOR_PRIVATE_KEY?.trim());
  const sponsorAllowlistConfigured = Boolean(process.env.SPONSOR_ALLOWED_PACKAGE_ID?.trim());
  const maxGasBudget = Number(process.env.SPONSOR_MAX_GAS_BUDGET || 10_000_000);
  const sponsorMissing: string[] = [];
  if (!sponsorKeyConfigured) sponsorMissing.push('SUI_SPONSOR_PRIVATE_KEY');
  if (!sponsorAllowlistConfigured) sponsorMissing.push('SPONSOR_ALLOWED_PACKAGE_ID');

  const walrusPub = Boolean(process.env.VITE_WALRUS_PUBLISHER_URL?.trim());
  const walrusAgg = Boolean(process.env.VITE_WALRUS_AGGREGATOR_URL?.trim());
  const walrusMissing: string[] = [];
  if (!walrusPub) walrusMissing.push('VITE_WALRUS_PUBLISHER_URL');
  if (!walrusAgg) walrusMissing.push('VITE_WALRUS_AGGREGATOR_URL');

  return {
    network,
    zkLogin: {
      googleConfigured,
      appleConfigured,
      proverConfigured,
      saltConfigured,
      enokiConfigured,
      ready: (googleConfigured || appleConfigured) && saltConfigured && (enokiConfigured || proverConfigured),
      missing: zkMissing,
    },
    kiosk: {
      packageConfigured,
      kioskConfigured,
      transferPolicyConfigured,
      ready: packageConfigured && kioskConfigured && transferPolicyConfigured,
      missing: kioskMissing,
    },
    sponsor: {
      configured: sponsorKeyConfigured && sponsorAllowlistConfigured,
      maxGasBudget: Number.isFinite(maxGasBudget) ? maxGasBudget : 10_000_000,
      allowlistConfigured: sponsorAllowlistConfigured,
      missing: sponsorMissing,
    },
    walrus: {
      configured: walrusPub && walrusAgg,
      missing: walrusMissing,
    },
  };
}

function sanitizeName(value: unknown): string {
  if (typeof value !== 'string') return 'LofiExplorer';
  const cleaned = value.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 20);
  return cleaned || 'LofiExplorer';
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  const allowedOrigin = process.env.ALLOWED_ORIGIN?.trim();
  app.use((req, res, next) => {
    if (allowedOrigin && req.headers.origin === allowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'lofi-quest', timestamp: new Date().toISOString() });
  });

  app.get('/api/config-status', (_req, res) => {
    res.json(getConfigStatus());
  });

  app.get('/api/leaderboard', (req, res) => {
    const modeFilter = req.query.mode;
    const filtered =
      modeFilter === 'story' || modeFilter === 'rescue'
        ? leaderboardEntries.filter((entry) => entry.mode === modeFilter)
        : leaderboardEntries;
    res.json({
      verification: 'Offchain Submitted',
      entries: filtered.slice(0, 25),
    });
  });

  app.post('/api/leaderboard', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(`lb:${clientIp}`, 20, 60_000)) {
      res.status(429).json({ error: 'Too many score submissions. Please wait a moment.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const mode = body?.mode;
    const levelId = typeof body?.levelId === 'string' ? body.levelId.slice(0, 40) : '';
    const coins = Number(body?.coins);
    const durationSec = Number(body?.durationSec);
    const objectiveCount = Number(body?.objectiveCount);
    const authType = body?.authType;

    if (mode !== 'story' && mode !== 'rescue') {
      res.status(400).json({ error: 'Invalid mode.' });
      return;
    }
    if (!levelId || !VALID_LEVEL_IDS.has(levelId)) {
      res.status(400).json({ error: 'Invalid levelId.' });
      return;
    }
    if (!Number.isFinite(coins) || coins < 0 || coins > 100_000) {
      res.status(400).json({ error: 'Invalid coin amount.' });
      return;
    }
    if (!Number.isFinite(durationSec) || durationSec < 1 || durationSec > 36_000) {
      res.status(400).json({ error: 'Invalid duration.' });
      return;
    }
    if (!Number.isFinite(objectiveCount) || objectiveCount < 1 || objectiveCount > 20) {
      res.status(400).json({ error: 'Invalid objective count.' });
      return;
    }

    const safeAuth =
      authType === 'google' || authType === 'apple' || authType === 'wallet' ? authType : 'guest';
    const timeBonus = Math.max(50, 600 - Math.round(durationSec) * 3);
    const score = Math.round(objectiveCount * 500 + coins * 10 + timeBonus);

    const entry: StoredLeaderboardEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      playerName: sanitizeName(body?.playerName),
      mode,
      levelId,
      score,
      durationSec: Math.round(durationSec),
      coins: Math.round(coins),
      authType: safeAuth,
      verification: 'Offchain Submitted',
      createdAt: new Date().toISOString(),
    };

    leaderboardEntries = [...leaderboardEntries, entry]
      .sort((a, b) => b.score - a.score || a.durationSec - b.durationSec)
      .slice(0, 100);
    saveLeaderboard();

    res.status(201).json({ entry });
  });

  app.post('/api/sponsor', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(`sponsor:${clientIp}`, 10, 60_000)) {
      res.status(429).json({
        configured: true,
        sponsored: false,
        reason: 'Sponsor rate limit exceeded. Please try again shortly.',
      });
      return;
    }

    const status = getConfigStatus();
    if (!status.sponsor.configured) {
      res.status(503).json({
        configured: false,
        sponsored: false,
        reason: 'Gas sponsorship is disabled until server credentials and Move package allowlists are configured.',
        missing: status.sponsor.missing,
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const sender = typeof body?.sender === 'string' ? body.sender.trim() : '';
    const target = typeof body?.target === 'string' ? body.target.trim() : '';
    const txBytesBase64 = typeof body?.txBytesBase64 === 'string' ? body.txBytesBase64.trim() : '';
    const gasBudget = Number(body?.gasBudget ?? status.sponsor.maxGasBudget);

    if (!/^0x[a-fA-F0-9]{64}$/.test(sender)) {
      res.status(400).json({ configured: true, sponsored: false, reason: 'Invalid Sui sender address.' });
      return;
    }
    const allowedPkg = process.env.SPONSOR_ALLOWED_PACKAGE_ID!.trim();
    if (!target.startsWith(`${allowedPkg}::`)) {
      res.status(403).json({
        configured: true,
        sponsored: false,
        reason: 'Move target is not in SPONSOR_ALLOWED_PACKAGE_ID allowlist.',
      });
      return;
    }
    if (!txBytesBase64 || txBytesBase64.length > 32768) {
      res.status(400).json({ configured: true, sponsored: false, reason: 'Invalid transaction bytes payload.' });
      return;
    }
    if (!Number.isFinite(gasBudget) || gasBudget <= 0 || gasBudget > status.sponsor.maxGasBudget) {
      res.status(400).json({
        configured: true,
        sponsored: false,
        reason: `Requested gasBudget exceeds cap (${status.sponsor.maxGasBudget} MIST).`,
      });
      return;
    }

    res.status(501).json({
      configured: true,
      sponsored: false,
      reason:
        'Sponsor signing key detected, but live Enoki / sponsor keypair signer execution requires deploying the Move contract target on Sui and wiring transaction kind validation.',
    });
  });

  const httpServer = http.createServer(app);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : { server: httpServer },
      },
      appType: 'spa',
    });

    if (disableHmr) {
      app.get('/@vite/client', (_req, res) => {
        res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay extends HTMLElement {}
`);
      });
    }

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`LOFI QUEST server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start LOFI QUEST server:', err);
  process.exit(1);
});
