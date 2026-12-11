import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import {
  readSessionPlayerId,
  requireCsrfGuard,
  setSessionCookie,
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

export function createRescueRouter(service: RescueService): express.Router {
  const router = express.Router();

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

  const requirePlayerId = (req: Request): string => {
    const pid = readSessionPlayerId(req);
    if (!pid) {
      throw createStorageError('No active authenticated player session.', 401, 'UNAUTHENTICATED');
    }
    return pid;
  };

  /* ------------------------------------------------------------------ */
  /* SESSION & AUTHENTICATION                                           */
  /* ------------------------------------------------------------------ */
  router.get('/session/me', async (req, res) => {
    try {
      const pid = readSessionPlayerId(req);
      const session = pid ? await service.getPlayerSession(pid) : null;
      const event = session ? session.event : await service.getEventStatus();
      res.json({
        authenticated: Boolean(session),
        player: session ? session.player : null,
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
      const existingPid = readSessionPlayerId(req);
      if (existingPid) {
        const existing = await service.getPlayerSession(existingPid);
        if (existing) {
          res.json({
            authenticated: true,
            player: existing.player,
            event: existing.event,
            rewardConfig: service.getRewardConfig(),
            storage: service.getStorageMetadata(),
          });
          return;
        }
      }

      const created = await service.createGuestSession();
      setSessionCookie(req, res, created.player.playerId);
      res.status(201).json({
        authenticated: true,
        player: created.player,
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
      // Creates a fresh server Guest session rather than letting a user drop to an arbitrary record
      const created = await service.createGuestSession();
      setSessionCookie(req, res, created.player.playerId);
      res.status(201).json({
        authenticated: true,
        player: created.player,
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
      const pid = requirePlayerId(req);
      const body = req.body as Record<string, unknown>;
      const updated = await service.updateProfileMeta(pid, String(body?.name ?? ''));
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
      const body = req.body as Record<string, unknown>;
      const challenge = await service.createWalletChallenge(String(body?.address ?? ''));
      res.json(challenge);
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  router.post('/session/wallet/verify', rateLimit('wverify', 20, 60_000), async (req, res) => {
    try {
      const body = req.body as Record<string, unknown>;
      const currentPlayerId = readSessionPlayerId(req);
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

      setSessionCookie(req, res, result.player.playerId);
      res.json({
        authenticated: true,
        upgradedGuest: result.upgradedGuest,
        switchedToExistingWallet: result.switchedToExistingWallet,
        player: result.player,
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
      const currentPlayerId = requirePlayerId(req);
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
      setSessionCookie(req, res, switched.player.playerId);
      res.json({
        authenticated: true,
        upgradedGuest: false,
        switchedToExistingWallet: true,
        player: switched.player,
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
  router.post('/economy/story-complete', rateLimit('story', 30, 60_000), async (req, res) => {
    try {
      const pid = requirePlayerId(req);
      const body = req.body as Record<string, unknown>;
      const outcome = await service.recordStoryComplete(pid, {
        idempotencyKey: String(body?.idempotencyKey ?? ''),
        levelId: String(body?.levelId ?? ''),
        mode: body?.mode === 'rescue' ? 'rescue' : 'story',
        won: Boolean(body?.won),
        stageCoins: Number(body?.stageCoins ?? 0),
        suiShardsEarned: Number(body?.suiShardsEarned ?? 0),
        durationSec: Number(body?.durationSec ?? 0),
      });
      res.json(outcome);
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  router.post('/economy/daily-claim', rateLimit('daily', 15, 60_000), async (req, res) => {
    try {
      const pid = requirePlayerId(req);
      const outcome = await service.claimDailyReward(pid);
      res.json(outcome);
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  router.post('/economy/cosmetic-unlock', rateLimit('cosmetic', 30, 60_000), async (req, res) => {
    try {
      const pid = requirePlayerId(req);
      const body = req.body as Record<string, unknown>;
      const outcome = await service.unlockCosmetic(pid, String(body?.cosmeticId ?? ''));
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
      const pid = readSessionPlayerId(req);
      const session = pid ? await service.getPlayerSession(pid) : null;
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
      const pid = requirePlayerId(req);
      const body = req.body as Record<string, unknown>;
      const result = await service.purchaseRescueEntry(pid, String(body?.idempotencyKey ?? ''));
      res.json(result);
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  router.post('/rescue/run/start', rateLimit('runstart', 30, 60_000), async (req, res) => {
    try {
      const pid = requirePlayerId(req);
      const body = req.body as Record<string, unknown>;
      const result = await service.startRescueRun(
        pid,
        String(body?.area ?? '') as Parameters<RescueService['startRescueRun']>[1]
      );
      res.json(result);
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  router.post('/rescue/run/heart', rateLimit('runheart', 60, 60_000), async (req, res) => {
    try {
      const pid = requirePlayerId(req);
      const body = req.body as Record<string, unknown>;
      const result = await service.recordHeartLoss(
        pid,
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
      const pid = requirePlayerId(req);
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
        pid,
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
      const pid = requirePlayerId(req);
      const body = (req.body || {}) as Record<string, unknown>;
      const result = await service.saveExpeditionState(pid, body as Parameters<RescueService['saveExpeditionState']>[1]);
      res.json(result);
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  router.post('/rescue/reward/claim', rateLimit('reward', 20, 60_000), async (req, res) => {
    try {
      const pid = requirePlayerId(req);
      const body = req.body as Record<string, unknown>;
      const result = await service.claimRescueReward(
        pid,
        String(body?.rewardKey ?? ''),
        String(body?.idempotencyKey ?? '')
      );
      res.json(result);
    } catch (err) {
      sendServiceError(res, err);
    }
  });

  return router;
}
