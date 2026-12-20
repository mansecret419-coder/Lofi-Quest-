import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { assertSessionConfig, readSessionToken, requireCsrfGuard } from './server/rescue/auth.ts';
import { FileRescueStorageRepository } from './server/rescue/fileRepository.ts';
import { RescueService } from './server/rescue/rescueService.ts';
import { createRescueRouter } from './server/rescue/routes.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const LEADERBOARD_FILE = '/tmp/lofi-quest-leaderboard.json';

// Simple per-IP sliding-window rate limiter
const rateBuckets = new Map<string, number[]>();
function isRateLimited(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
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
  if (!enokiConfigured && !saltConfigured) {
    zkMissing.push('VITE_ZKLOGIN_SALT_URL (or VITE_ENOKI_API_KEY)');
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
      ready: (googleConfigured || appleConfigured) && (enokiConfigured || (proverConfigured && saltConfigured)),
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

async function startServer() {
  assertSessionConfig();
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  const allowedOrigin = process.env.ALLOWED_ORIGIN?.trim();
  app.use((req, res, next) => {
    if (allowedOrigin && req.headers.origin === allowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Temporary Phase 2 Express file-backed repository (development only; behind clean interface)
  const rescueRepo = new FileRescueStorageRepository();
  const rescueService = new RescueService(rescueRepo);
  app.use('/api', createRescueRouter(rescueService, { leaderboardFilePath: LEADERBOARD_FILE }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'lofi-quest', timestamp: new Date().toISOString() });
  });

  app.get('/api/config-status', (_req, res) => {
    res.json(getConfigStatus());
  });

  app.post('/api/sponsor', requireCsrfGuard, async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(`sponsor:${clientIp}`, 10, 60_000)) {
      res.status(429).json({
        configured: true,
        sponsored: false,
        reason: 'Sponsor rate limit exceeded. Please try again shortly.',
      });
      return;
    }

    const tok = readSessionToken(req);
    const session = tok
      ? await rescueService.validateSessionToken(tok.playerId, tok.sessionVersion)
      : null;
    if (!session) {
      res.status(401).json({
        configured: true,
        sponsored: false,
        reason: 'Active authenticated session is required for gas sponsorship.',
      });
      return;
    }
    if (session.player.authProvider === 'guest') {
      res.status(401).json({
        configured: true,
        sponsored: false,
        reason: 'Sign in with a Sui Wallet or zkLogin account before requesting gas sponsorship.',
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
