import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import {
  readSessionToken,
  requireCsrfGuard,
  setSessionCookie,
  signSessionToken,
  signWalletSwitchToken,
  verifyWalletSwitchToken,
} from './auth.ts';
import { RescueService } from './rescueService.ts';
import { createStorageError, type StorageRepoError } from './types.ts';

function sendServiceError(res: Response, err: unknown): void {
  const repoErr = err as StorageRepoError;
  const status = typeof repoErr?.statusCode === 'number' ? repoErr.statusCode : 500;
  const message = repoErr instanceof Error ? repoErr.message : 'Internal server error.';
  res.status(status).json({
    error: message,
    code: repoErr?.code || 'INTERNAL_ERROR',
  });
}

interface StoredLeaderboardEntry {
  id: string;
  runId?: string;
  playerName: string;
  mode: 'story' | 'rescue' | 'survival';
  levelId: string;
  score: number;
  durationSec: number;
  coins: number;
  authType: 'guest' | 'google' | 'apple' | 'wallet';
  verification: 'Offchain Verified';
  createdAt: string;
}

export interface RescueRouterOptions {
  leaderboardFilePath?: string;
}

export function createRescueRouter(
  service: RescueService,
  options: RescueRouterOptions = {}
): express.Router {
  const router = express.Router();
  const leaderboardFilePath = options.leaderboardFilePath || '/tmp/lofi-quest-leaderboard.json';

  let leaderboardEntries: StoredLeaderboardEntry[] = [];
  try {
    if (fs.existsSync(leaderboardFilePath)) {
      const raw = fs.readFileSync(leaderboardFilePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        leaderboardEntries = parsed.slice(0, 100);
      }
    }
  } catch {
    leaderboardEntries = [];
  }

  const saveLeaderboard = () => {
    try {
      fs.mkdirSync(path.dirname(leaderboardFilePath), { recursive: true });
      fs.writeFileSync(leaderboardFilePath, JSON.stringify(leaderboardEntries, null, 2), 'utf8');
    } catch {
      // Non-fatal in ephemeral containers
    }
  };

  // Simple per-IP sliding-window limiter for session/economy/rescue routes
  const buckets = new Map<string, number[]>();
  const rateLimit = (scope: string, maxRequests: number, windowMs: number) => {
    return (req: Request, res: Response, next: NextFunction) => {
      const key = `${scope}:${req.ip || 'unknown'}`;
      const now = Date.now();
      const recent = (buckets.get(key) || []).filter((t) => now - t < windowMs);
      if (recent.length >= maxRequests) {
        buckets.set(key, recent);
        res.status(429).json({ error: 'Rate limit exceeded. Please retry shortly.' });
        return;
      }
      recent.push(now);
      buckets.set(key, recent);
      next();
    };
  };

  // Enforce Origin + X-Requested-With CSRF guard on all mutating endpoints
  router.use(requireCsrfGuard);

  const resolveSession = async (req: Request) => {
    const tok = readSessionToken(req);
    if (!tok) return null;
    return service.validateSessionToken(tok.playerId, tok.sessionVersion);
  };

  const requireAuthenticatedSession = async (req: Request) => {
    const session = await resolveSession(req);
    if (!session) {
      throw createStorageError('No active authenticated player session.', 401, 'UNAUTHENTICATED');
    }
    return session;
  };

  const requireNonGuestSession = async (req: Request) => {
    const session = await requireAuthenticatedSession(req);
    if (session.player.authProvider === 'guest') {
      throw createStorageError(
        'Authentication is required before accessing Rescue Mode actions. Please sign in first.',
        401,
        'AUTH_REQUIRED'
      );
    }
    return session;
  };

  /* ------------------------------------------------------------------ */
  /* SESSION & AUTHENTICATION                                           */
  /* ------------------------------------------------------------------ */
  router.get('/session/me', async (req, res) => {
    try {
      const session = await resolveSession(req);
      const event = session ? session.event : await service.getEventStatus();
      res.json({
        authenticated: Boolean(session),
        player: session ? session.player : null,
        sessionToken: session
          ? signSessionToken(session.player.playerId, session.sessionVersion)
          : undefined,
        event,
        rewardConfig: service.getRewardConfig(),
        storage: service.getStorageMetadata(),
      });
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  router.post('/session/guest', rateLimit('guest', 20, 60_000), async (req, res) => {
    try {
      const existing = await resolveSession(req);
      if (existing) {
        const sessionToken = setSessionCookie(
          req,
          res,
          existing.player.playerId,
          existing.sessionVersion
        );
        res.json({
          authenticated: true,
          player: existing.player,
          sessionToken,
          event: existing.event,
          rewardConfig: service.getRewardConfig(),
          storage: service.getStorageMetadata(),
        });
        return;
      }

      const created = await service.createGuestSession();
      const sessionToken = setSessionCookie(req, res, created.player.playerId, 1);
      res.status(201).json({
        authenticated: true,
        player: created.player,
        sessionToken,
        event: created.event,
        rewardConfig: service.getRewardConfig(),
        storage: service.getStorageMetadata(),
      });
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  router.post('/session/disconnect-to-guest', rateLimit('disconnect', 20, 60_000), async (req, res) => {
    try {
      // Revoke the outgoing session's HMAC tokens before issuing a fresh Guest session
      const outgoing = await resolveSession(req);
      if (outgoing) {
        await service.bumpSessionVersion(outgoing.player.playerId);
      }
      const created = await service.createGuestSession();
      const sessionToken = setSessionCookie(req, res, created.player.playerId, 1);
      res.status(201).json({
        authenticated: true,
        player: created.player,
        sessionToken,
        event: created.event,
        rewardConfig: service.getRewardConfig(),
        storage: service.getStorageMetadata(),
      });
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  router.post('/session/profile', rateLimit('profile', 30, 60_000), async (req, res) => {
    try {
      const session = await requireAuthenticatedSession(req);
      const body = req.body as Record<string, unknown>;
      const updated = await service.updateProfileMeta(session.player.playerId, String(body?.name ?? ''));
      res.json({
        authenticated: true,
        player: updated.player,
        event: updated.event,
      });
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  router.post('/session/wallet/challenge', rateLimit('wchallenge', 30, 60_000), async (req, res) => {
    try {
      const session = await requireAuthenticatedSession(req);
      const body = req.body as Record<string, unknown>;
      const challenge = await service.createWalletChallenge(
        String(body?.address ?? ''),
        session.player.playerId
      );
      res.json(challenge);
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  router.post('/session/wallet/verify', rateLimit('wverify', 20, 60_000), async (req, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      const currentSession = await requireAuthenticatedSession(req);
      const currentPlayerId = currentSession.player.playerId;
      const result = await service.verifyWalletSignatureAndBind({
        challengeId: String(body?.challengeId ?? ''),
        address: String(body?.address ?? ''),
        signature: String(body?.signature ?? ''),
        currentPlayerId,
      });

      if (result.requiresSwitchConfirmation) {
        const switchToken = signWalletSwitchToken({
          guestPlayerId: result.guestPlayerId,
          walletPlayerId: result.walletPlayerId,
          walletAddress: result.walletAddress,
        });
        // Keep current Guest session cookie untouched until player explicitly confirms switching.
        res.json({
          authenticated: false,
          requiresSwitchConfirmation: true,
          switchToken,
          walletAddress: result.walletAddress,
          guestSummary: result.guestSummary,
          existingWalletSummary: result.existingWalletSummary,
          message:
            'This Sui wallet already owns a saved explorer account. Switching will not merge your current Guest Coins or progress. Confirm to switch, or cancel to keep playing as Guest.',
          player: null,
          event: result.event,
          rewardConfig: service.getRewardConfig(),
          storage: service.getStorageMetadata(),
        });
        return;
      }

      const nextVersion = await service.getSessionVersion(result.player.playerId);
      const sessionToken = setSessionCookie(req, res, result.player.playerId, nextVersion);
      res.json({
        authenticated: true,
        upgradedGuest: result.upgradedGuest,
        switchedToExistingWallet: result.switchedToExistingWallet,
        player: result.player,
        sessionToken,
        event: result.event,
        rewardConfig: service.getRewardConfig(),
        storage: service.getStorageMetadata(),
      });
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  router.post('/session/wallet/confirm-switch', rateLimit('wswitch', 15, 60_000), async (req, res) => {
    try {
      const currentSession = await requireAuthenticatedSession(req);
      const currentPlayerId = currentSession.player.playerId;
      const body = req.body as Record<string, unknown>;
      const switchToken = typeof body?.switchToken === 'string' ? body.switchToken.trim() : '';
      const payload = verifyWalletSwitchToken(switchToken);
      if (!payload || payload.guestPlayerId !== currentPlayerId) {
        throw createStorageError(
          'Invalid or expired wallet switch confirmation token.',
          403,
          'INVALID_SWITCH_TOKEN'
        );
      }

      const switched = await service.confirmWalletSwitch(payload.walletPlayerId);
      await service.bumpSessionVersion(currentPlayerId);
      const nextVersion = await service.getSessionVersion(switched.player.playerId);
      const sessionToken = setSessionCookie(req, res, switched.player.playerId, nextVersion);
      res.json({
        authenticated: true,
        upgradedGuest: false,
        switchedToExistingWallet: true,
        player: switched.player,
        sessionToken,
        event: switched.event,
        rewardConfig: service.getRewardConfig(),
        storage: service.getStorageMetadata(),
      });
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  /* ------------------------------------------------------------------ */
  /* AUTHORITATIVE OFF-CHAIN ECONOMY (PRESERVED RATES, 0 INITIAL COINS) */
  /* ------------------------------------------------------------------ */
  router.post('/economy/story-start', rateLimit('story_start', 30, 60_000), async (req, res) => {
    try {
      const session = await requireAuthenticatedSession(req);
      const pid = session.player.playerId;
      const body = (req.body || {}) as Record<string, unknown>;
      const levelId = String(body?.levelId ?? '');
      const mode = body?.mode;
      if (mode !== 'story' && mode !== 'rescue') {
        throw createStorageError('Invalid mode.', 400, 'MODE_MISMATCH');
      }
      const started = await service.startStoryRun(pid, levelId, mode);
      res.status(201).json(started);
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  router.post('/economy/story-complete', rateLimit('story', 30, 60_000), async (req, res) => {
    try {
      const session = await requireAuthenticatedSession(req);
      const pid = session.player.playerId;

      const body = (req.body || {}) as Record<string, unknown>;
      const payload = {
        idempotencyKey: String(body?.idempotencyKey ?? ''),
        storyRunId: typeof body?.storyRunId === 'string' ? body.storyRunId : '',
        levelId: String(body?.levelId ?? ''),
        mode: (body?.mode === 'rescue' ? 'rescue' : body?.mode === 'story' ? 'story' : '') as
          | 'story'
          | 'rescue',
        won: Boolean(body?.won),
        stageCoins: Number(body?.stageCoins ?? 0),
        suiShardsEarned: Number(body?.suiShardsEarned ?? 0),
        durationSec: Number(body?.durationSec ?? 0),
      };
      if (payload.mode !== 'story' && payload.mode !== 'rescue') {
        throw createStorageError('Invalid mode.', 400, 'MODE_MISMATCH');
      }

      if (session.player.authProvider === 'guest') {
        const pendingOutcome = await service.recordPendingStoryReward(pid, payload, {
          requireServerRun: true,
        });
        res.json(pendingOutcome);
        return;
      }

      const outcome = await service.recordStoryComplete(pid, payload, {
        requireServerRun: true,
      });
      const pending = outcome.player.pendingStoryRewards || [];
      const totalPendingCoins = pending.reduce((sum, p) => sum + p.coinsPending, 0);
      const totalPendingXp = pending.reduce((sum, p) => sum + p.xpPending, 0);
      res.json({
        status: 'claimed',
        ...outcome,
        pendingRewards: pending,
        totalPendingCoins,
        totalPendingXp,
      });
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  router.post('/economy/claim-pending-rewards', rateLimit('claim_pending', 20, 60_000), async (req, res) => {
    try {
      const session = await requireAuthenticatedSession(req);
      const pid = session.player.playerId;
      const body = (req.body || {}) as Record<string, unknown>;
      const idempotencyKey =
        typeof body?.idempotencyKey === 'string' && body.idempotencyKey.trim()
          ? body.idempotencyKey.trim()
          : undefined;
      const outcome = await service.claimPendingStoryRewards(pid, { idempotencyKey });
      res.json(outcome);
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  router.post('/economy/daily-claim', rateLimit('daily', 15, 60_000), async (req, res) => {
    try {
      const session = await requireAuthenticatedSession(req);
      const outcome = await service.claimDailyReward(session.player.playerId);
      res.json(outcome);
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  router.post('/economy/cosmetic-unlock', rateLimit('cosmetic', 30, 60_000), async (req, res) => {
    try {
      const session = await requireAuthenticatedSession(req);
      const body = req.body as Record<string, unknown>;
      const outcome = await service.unlockCosmetic(session.player.playerId, String(body?.cosmeticId ?? ''));
      res.json(outcome);
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  /* ------------------------------------------------------------------ */
  /* FROSTPEAK RESCUE MODE EVENT, ENTRY, RUNS & EXPEDITION PERSISTENCE   */
  /* ------------------------------------------------------------------ */
  router.get('/rescue/npc-assets', (_req, res) => {
    const npcFiles = {
      village_elder: 'village-elder.png',
      village_miner: 'village-miner.png',
      the_family: 'the-family.png',
      mountain_explorer: 'mountain-explorer.png',
      rescue_leader: 'rescue-leader.png',
    } as const;
    const baseDir = path.resolve(process.cwd(), 'public', 'assets', 'rescue-npcs');
    const assets: Record<string, boolean> = {};
    for (const [npcId, fileName] of Object.entries(npcFiles)) {
      assets[npcId] = fs.existsSync(path.join(baseDir, fileName));
    }
    res.json({ assets });
  });

  router.get('/rescue/status', async (req, res) => {
    try {
      const session = await resolveSession(req);
      const event = session ? session.event : await service.getEventStatus();
      res.json({
        authenticated: Boolean(session),
        event,
        rescue: session ? session.player.rescue : null,
        coins: session ? session.player.coins : null,
        rewardConfig: service.getRewardConfig(),
        storage: service.getStorageMetadata(),
      });
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  router.post('/rescue/enter', rateLimit('enter', 15, 60_000), async (req, res) => {
    try {
      const session = await requireNonGuestSession(req);
      const body = req.body as Record<string, unknown>;
      const result = await service.purchaseRescueEntry(
        session.player.playerId,
        String(body?.idempotencyKey ?? '')
      );
      res.json(result);
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  router.post('/rescue/run/start', rateLimit('runstart', 30, 60_000), async (req, res) => {
    try {
      const session = await requireNonGuestSession(req);
      const body = req.body as Record<string, unknown>;
      const result = await service.startRescueRun(
        session.player.playerId,
        String(body?.area ?? '') as Parameters<RescueService['startRescueRun']>[1]
      );
      res.json(result);
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  router.post('/rescue/run/heart', rateLimit('runheart', 60, 60_000), async (req, res) => {
    try {
      const session = await requireNonGuestSession(req);
      const body = req.body as Record<string, unknown>;
      const result = await service.recordHeartLoss(
        session.player.playerId,
        String(body?.runId ?? ''),
        Number(body?.fromHearts),
        Number(body?.toHearts)
      );
      res.json(result);
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  router.post('/rescue/run/fail', rateLimit('runfail', 30, 60_000), async (req, res) => {
    try {
      const session = await requireNonGuestSession(req);
      const body = req.body as Record<string, unknown>;
      const rawPrior = body?.priorHeartTransition as Record<string, unknown> | undefined;
      const priorHeartTransition =
        rawPrior &&
        typeof rawPrior === 'object' &&
        Number.isInteger(Number(rawPrior.fromHearts)) &&
        Number.isInteger(Number(rawPrior.toHearts))
          ? {
              fromHearts: Number(rawPrior.fromHearts),
              toHearts: Number(rawPrior.toHearts),
            }
          : undefined;

      const result = await service.confirmMissionFailure(
        session.player.playerId,
        String(body?.runId ?? ''),
        String(body?.idempotencyKey ?? ''),
        priorHeartTransition
      );
      res.json(result);
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  router.put('/rescue/state', rateLimit('state', 60, 60_000), async (req, res) => {
    try {
      const session = await requireNonGuestSession(req);
      const body = (req.body || {}) as Record<string, unknown>;
      const result = await service.saveExpeditionState(
        session.player.playerId,
        body as Parameters<RescueService['saveExpeditionState']>[1],
        { requireAuth: true, requireEntry: true }
      );
      res.json(result);
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  router.post('/rescue/reward/claim', rateLimit('reward', 20, 60_000), async (req, res) => {
    try {
      const session = await requireNonGuestSession(req);
      const body = req.body as Record<string, unknown>;
      const result = await service.claimRescueReward(
        session.player.playerId,
        String(body?.rewardKey ?? ''),
        String(body?.idempotencyKey ?? '')
      );
      res.json(result);
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  /* ------------------------------------------------------------------ */
  /* SURVIVAL MODE RUNS                                                 */
  /* ------------------------------------------------------------------ */
  router.post('/survival/start', rateLimit('survival_start', 30, 60_000), async (req, res) => {
    try {
      const pid = requirePlayerId(req);
      const session = await service.getPlayerSession(pid);
      if (!session) {
        throw createStorageError('No active authenticated player session.', 401, 'UNAUTHENTICATED');
      }
      const body = (req.body || {}) as Record<string, unknown>;
      const started = await service.startSurvivalRun(pid, String(body?.battlegroundId ?? ''));
      res.status(201).json(started);
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  router.post('/survival/complete', rateLimit('survival_complete', 30, 60_000), async (req, res) => {
    try {
      const pid = requirePlayerId(req);
      const session = await service.getPlayerSession(pid);
      if (!session) {
        throw createStorageError('No active authenticated player session.', 401, 'UNAUTHENTICATED');
      }
      const body = (req.body || {}) as Record<string, unknown>;
      const completed = await service.completeSurvivalRun(pid, {
        idempotencyKey: String(body?.idempotencyKey ?? ''),
        runId: String(body?.runId ?? ''),
        battlegroundId: String(body?.battlegroundId ?? '') as Parameters<
          RescueService['completeSurvivalRun']
        >[1]['battlegroundId'],
        won: Boolean(body?.won),
        wavesCleared: Number(body?.wavesCleared ?? 0),
        totalCalmed: Number(body?.totalCalmed ?? 0),
        beastsCalmed: Number(body?.beastsCalmed ?? 0),
        heartsRemaining: Number(body?.heartsRemaining ?? 0),
        durationSec: Number(body?.durationSec ?? 0),
      });
      res.json(completed);
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  router.get('/leaderboard', (req, res) => {
    const modeFilter = req.query.mode;
    const filtered =
      modeFilter === 'story' || modeFilter === 'rescue' || modeFilter === 'survival'
        ? leaderboardEntries.filter((entry) => entry.mode === modeFilter)
        : leaderboardEntries;
    res.json({
      verification: 'Offchain Verified',
      entries: filtered.slice(0, 25).map(({ runId: _runId, ...publicEntry }) => publicEntry),
    });
  });

  router.post('/leaderboard', rateLimit('leaderboard', 20, 60_000), async (req, res) => {
    try {
      const session = await requireAuthenticatedSession(req);
      const pid = session.player.playerId;

      const body = (req.body || {}) as Record<string, unknown>;
      const mode = body?.mode;
      const levelId = typeof body?.levelId === 'string' ? body.levelId.trim().slice(0, 40) : '';
      const runId = typeof body?.runId === 'string' ? body.runId.trim().slice(0, 80) : undefined;

      if (mode !== 'story' && mode !== 'rescue' && mode !== 'survival') {
        throw createStorageError('Invalid mode.', 400, 'INVALID_MODE');
      }
      if (!levelId || !/^[a-z0-9_-]+$/i.test(levelId)) {
        throw createStorageError('Invalid levelId.', 400, 'INVALID_LEVEL');
      }

      const verified =
        mode === 'survival'
          ? await service.consumeVerifiedSurvivalLeaderboardRun(pid, {
              battlegroundId: levelId,
              runId,
            })
          : await service.consumeVerifiedLeaderboardRun(pid, {
              levelId,
              mode,
              runId,
            });

      if (leaderboardEntries.some((existing) => existing.runId && existing.runId === verified.runId)) {
        throw createStorageError(
          'This run score has already been submitted to the leaderboard.',
          409,
          'LEADERBOARD_DUPLICATE_RUN'
        );
      }

      const storedEntry: StoredLeaderboardEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        runId: verified.runId,
        playerName: verified.playerName,
        mode: verified.mode,
        levelId: verified.levelId,
        score: verified.score,
        durationSec: verified.durationSec,
        coins: verified.coins,
        authType: verified.authType,
        verification: 'Offchain Verified',
        createdAt: new Date().toISOString(),
      };

      leaderboardEntries = [...leaderboardEntries, storedEntry]
        .sort((a, b) => b.score - a.score || a.durationSec - b.durationSec)
        .slice(0, 100);
      saveLeaderboard();

      const { runId: _hiddenRunId, ...publicEntry } = storedEntry;
      res.status(201).json({ entry: publicEntry });
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  return router;
}
